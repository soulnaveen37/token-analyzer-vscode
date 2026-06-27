/* eslint-disable @typescript-eslint/no-explicit-any */
export function formatJson(data: any): string {
  return JSON.stringify(data, null, 2);
}
