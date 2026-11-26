/**
 * Privacy: only the tool name and country code are sent. Never file names, images or personal data.
 */
export type ToolEvent = 'tool_started' | 'tool_completed' | 'tool_failed' | 'feedback_up' | 'feedback_down';

export function track(event: ToolEvent, props: { tool: string; country: string }): void {
  try {
    const w = window as unknown as { plausible?: (name: string, opts: { props: Record<string, string> }) => void };
    w.plausible?.(event, { props: { tool: props.tool, country: props.country } });
  } catch {
    // analytics must never break the tool
  }
}
