export const EVENT_PRESETS = {
  push: {
    ref: 'refs/heads/main',
    repository: { full_name: 'gortega-strix/api-demo' },
    commits: [
      {
        id: '9a8b7c6d5e4f30211203f4e5d6c7b8a990817263',
        message: 'demo: cambio de ejemplo',
      },
    ],
  },
  pull_request: {
    action: 'opened',
    number: 42,
    pull_request: {
      title: 'Demo PR',
      state: 'open',
      head: { ref: 'feature/demo' },
      base: { ref: 'main' },
    },
  },
  ping: {
    zen: 'Keep it logically awesome.',
    hook_id: 123456,
    hook: { type: 'Repository', active: true },
  },
  release: {
    action: 'published',
    release: { tag_name: 'v1.0.0', name: 'Demo release', prerelease: false },
  },
  issues: {
    action: 'opened',
    issue: { number: 7, title: 'Demo issue', state: 'open' },
  },
};

export const EVENT_TYPES = Object.keys(EVENT_PRESETS);

/** Payload de ejemplo (JSON pretty) para un tipo de evento; '{}' si no hay preset. */
export function payloadTemplate(event) {
  return JSON.stringify(EVENT_PRESETS[event] ?? {}, null, 2);
}
