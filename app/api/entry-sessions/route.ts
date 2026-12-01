import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

import {
  completeEntrySession,
  startEntrySession,
  updateEntrySessionStartDate,
} from '@/services/entry-session-service';

function redirectToEntryPage(
  request: Request,
  query: Record<string, string>
) {
  const url = new URL('/transactions/new', request.url);
  Object.entries(query).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const formData = await request.formData();
  const intent = String(formData.get('intent') ?? '');

  try {
    if (intent === 'start') {
      await startEntrySession({
        userId,
        startDate: String(formData.get('startDate') ?? ''),
      });

      return redirectToEntryPage(request, {
        sessionStarted: '1',
      });
    }

    if (intent === 'complete') {
      await completeEntrySession({
        userId,
        sessionId: String(formData.get('sessionId') ?? ''),
        endDate: String(formData.get('endDate') ?? ''),
      });

      return redirectToEntryPage(request, {
        sessionCompleted: '1',
      });
    }

    if (intent === 'update-start') {
      await updateEntrySessionStartDate({
        userId,
        sessionId: String(formData.get('sessionId') ?? ''),
        startDate: String(formData.get('startDate') ?? ''),
      });

      return redirectToEntryPage(request, {
        sessionStartUpdated: '1',
      });
    }

    return NextResponse.json(
      { error: 'Invalid session action' },
      { status: 400 }
    );
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Session action failed';

    const code = message.includes('end date')
      ? 'invalid-end'
      : message.includes('cannot be changed after adding transactions')
        ? 'start-locked'
        : message.includes('active') || message.includes('already completed')
        ? 'closed'
        : 'invalid-date';

    return redirectToEntryPage(request, {
      sessionError: code,
    });
  }
}
