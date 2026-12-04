/** "Clear my numbers" on the adult tools. The saved profile is shared by every calculator, so ask first,
 *  and keep the TFSA log (a year-long record) unless it's cleared on the TFSA page itself. */
export const PROFILE_KEY = "ontario-money-profile-v1";
export function clearProfile(): boolean {
  if (!window.confirm("This clears the numbers you entered on every Ontario Money calculator, because they share your answers. Your TFSA deposit log is kept. Clear them?")) return false;
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const keep: Record<string, unknown> = { version: 1 };
    if (p.tfsa) keep.tfsa = p.tfsa;
    if (p.tfsaRoom) keep.tfsaRoom = p.tfsaRoom;
    if (keep.tfsa || keep.tfsaRoom) localStorage.setItem(PROFILE_KEY, JSON.stringify(keep)); else localStorage.removeItem(PROFILE_KEY);
  } catch { /* storage blocked */ }
  return true;
}
