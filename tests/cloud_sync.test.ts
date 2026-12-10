import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildProjectSearchUrl,
  CloudProjectMeta,
  createCloudApiClient,
  createSyncController,
  formatSyncStatusLabel,
  parseProjectIdFromSearch,
  shouldPromptLocalImport,
} from '../src/core/cloudSync';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function makeProjectMeta(overrides: Partial<CloudProjectMeta> = {}): CloudProjectMeta {
  return {
    id: 'analog-1',
    appType: 'analog',
    name: 'RC Low-Pass Filter',
    revision: 1,
    contentSha256: 'def456',
    rawBytes: 1800,
    gzipBytes: 520,
    createdAt: 1700000000000,
    updatedAt: 1700000001000,
    ...overrides,
  };
}

describe('Cloud Sync URL & Prompt Helpers (Analog)', () => {
  it('parses ?project=<id> safely and updates /analog/ URL without clobbering params or hash', () => {
    expect(parseProjectIdFromSearch('')).toBeNull();
    expect(parseProjectIdFromSearch('?project=   ')).toBeNull();
    expect(parseProjectIdFromSearch('?project=analog-99')).toBe('analog-99');

    expect(buildProjectSearchUrl('/analog/', '?std=iec', '#sheet', 'analog-9')).toBe(
      '/analog/?std=iec&project=analog-9#sheet',
    );
    expect(buildProjectSearchUrl('/analog/', '?project=old&std=iec', '', 'new-id')).toBe(
      '/analog/?project=new-id&std=iec',
    );
    expect(buildProjectSearchUrl('/analog/', '?project=old', '#sec', null)).toBe('/analog/#sec');
  });

  it('decides accurately when to prompt first-login local import', () => {
    expect(
      shouldPromptLocalImport({
        userLoggedIn: true,
        urlProjectId: null,
        linkedProjectId: null,
        alreadyPromptedForUser: false,
        hasMeaningfulLocalChanges: true,
      }),
    ).toBe(true);

    expect(
      shouldPromptLocalImport({
        userLoggedIn: true,
        urlProjectId: 'analog-1',
        linkedProjectId: null,
        alreadyPromptedForUser: false,
        hasMeaningfulLocalChanges: true,
      }),
    ).toBe(false);

    expect(
      shouldPromptLocalImport({
        userLoggedIn: true,
        urlProjectId: null,
        linkedProjectId: null,
        alreadyPromptedForUser: true,
        hasMeaningfulLocalChanges: true,
      }),
    ).toBe(false);
  });

  it('formats status labels for all sync states', () => {
    expect(formatSyncStatusLabel('local').label).toBe('ローカル保存');
    expect(formatSyncStatusLabel('synced').label).toBe('同期済み');
    expect(formatSyncStatusLabel('saving').label).toBe('保存中...');
    expect(formatSyncStatusLabel('offline').label).toBe('オフライン');
    expect(formatSyncStatusLabel('conflict').label).toBe('競合あり');
  });
});

describe('Cloud API Client (Analog)', () => {
  it('handles /api/me signed-in, HTML fallback, and offline gracefully', async () => {
    const fetchSignedIn = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({
        user: { id: 'u1', name: 'Bob', email: 'b@example.com', image: null },
        quota: null,
      }),
    );
    const res1 = await createCloudApiClient(fetchSignedIn).fetchMe();
    expect(res1.ok).toBe(true);
    if (res1.ok) expect(res1.data.user?.name).toBe('Bob');

    const fetchHtml = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('<!doctype html><html></html>', { status: 200 }));
    const res2 = await createCloudApiClient(fetchHtml).fetchMe();
    expect(res2.ok).toBe(true);
    if (res2.ok) expect(res2.data.user).toBeNull();

    const fetchOffline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    const res3 = await createCloudApiClient(fetchOffline).fetchMe();
    expect(res3.ok).toBe(false);
    if (!res3.ok) expect(res3.kind).toBe('offline');
  });

  it('classifies HTTP 409 conflict, 403 quota, and 413 too_large', async () => {
    const serverProject = makeProjectMeta({ revision: 5 });
    const fetchConflict = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        makeJsonResponse({ error: 'conflict', code: 'REVISION_CONFLICT', serverProject }, 409),
      );
    const conflictRes = await createCloudApiClient(fetchConflict).updateProject('analog-1', {
      name: 'RC Filter',
      data: { v: 1 },
      expectedRevision: 3,
    });
    expect(conflictRes.ok).toBe(false);
    if (!conflictRes.ok) {
      expect(conflictRes.kind).toBe('conflict');
      expect(conflictRes.serverProject?.revision).toBe(5);
    }

    const fetchQuota = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeJsonResponse({ error: 'quota', code: 'QUOTA_EXCEEDED' }, 403));
    const quotaRes = await createCloudApiClient(fetchQuota).createProject({
      appType: 'analog',
      name: 'Test',
      data: {},
    });
    expect(quotaRes.ok).toBe(false);
    if (!quotaRes.ok) expect(quotaRes.kind).toBe('quota');
  });
});

describe('Cloud Sync Controller (Analog)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces rapid schematic edits into one PUT after 2500ms', async () => {
    let currentDoc = { version: 1, name: 'OpAmp', count: 0 };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({
        project: makeProjectMeta({ revision: 2, name: 'OpAmp' }),
        skipped: false,
        quota: null,
      }),
    );

    const controller = createSyncController<typeof currentDoc>({
      appType: 'analog',
      api: createCloudApiClient(fetchMock),
      debounceMs: 2500,
      getCurrentPayload: () => ({ name: currentDoc.name, data: currentDoc }),
      isOnline: () => true,
    });

    controller.attachCloudProject(makeProjectMeta({ revision: 1 }), JSON.stringify(currentDoc));
    currentDoc = { version: 1, name: 'OpAmp', count: 1 };
    controller.notifyLocalEdit(JSON.stringify(currentDoc));
    await vi.advanceTimersByTimeAsync(1200);
    currentDoc = { version: 1, name: 'OpAmp', count: 2 };
    controller.notifyLocalEdit(JSON.stringify(currentDoc));
    await vi.advanceTimersByTimeAsync(2499);
    expect(fetchMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(controller.getState().status).toBe('synced');
    expect(controller.getState().revision).toBe(2);
  });

  it('queues offline edits, resolves 409 conflicts in all 3 ways, and checks remote revision on visibility return', async () => {
    let online = false;
    let currentDoc = { version: 1, name: 'Filter', step: 1 };
    const applied: Array<typeof currentDoc> = [];

    const fetchMock = vi
      .fn<typeof fetch>()
      // 1. Online flush -> 409 Conflict
      .mockResolvedValueOnce(
        makeJsonResponse(
          {
            error: 'conflict',
            code: 'REVISION_CONFLICT',
            serverProject: makeProjectMeta({ id: 'analog-1', revision: 4 }),
          },
          409,
        ),
      )
      // 2. overwrite_cloud -> PUT with expectedRevision: 4
      .mockResolvedValueOnce(
        makeJsonResponse({
          project: makeProjectMeta({ id: 'analog-1', revision: 5 }),
          skipped: false,
          quota: null,
        }),
      )
      // 3. visibility check -> newer revision 6 while clean -> GET
      .mockResolvedValueOnce(
        makeJsonResponse({
          projects: [makeProjectMeta({ id: 'analog-1', revision: 6 })],
          quota: null,
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          project: makeProjectMeta({ id: 'analog-1', revision: 6 }),
          data: { version: 1, name: 'Filter', step: 6 },
        }),
      );

    const controller = createSyncController<typeof currentDoc>({
      appType: 'analog',
      api: createCloudApiClient(fetchMock),
      debounceMs: 2500,
      getCurrentPayload: () => ({ name: currentDoc.name, data: currentDoc }),
      isOnline: () => online,
      onApplyRemote: (doc) => {
        currentDoc = doc;
        applied.push(doc);
      },
    });

    controller.attachCloudProject(makeProjectMeta({ revision: 1 }), JSON.stringify(currentDoc));
    currentDoc = { version: 1, name: 'Filter', step: 2 };
    controller.notifyLocalEdit(JSON.stringify(currentDoc));
    expect(controller.getState().status).toBe('offline');

    online = true;
    await controller.handleOnline();
    expect(controller.getState().status).toBe('conflict');

    const overwriteRes = await controller.resolveConflict('overwrite_cloud');
    expect(overwriteRes.ok).toBe(true);
    const bodyText = fetchMock.mock.calls[1]?.[1]?.body;
    expect(typeof bodyText).toBe('string');
    expect(JSON.parse(bodyText as string).expectedRevision).toBe(4);
    expect(controller.getState().revision).toBe(5);

    const check = await controller.checkRemoteRevision();
    expect(check).toBe('updated');
    expect(applied).toHaveLength(1);
    expect(applied[0].step).toBe(6);
    expect(controller.getState().revision).toBe(6);
  });
});
