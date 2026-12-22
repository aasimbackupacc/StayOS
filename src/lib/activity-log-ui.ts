export type ActivityLogItem = {
  id: string;
  hotelId: string;
  hotelName: string;
  bookingId: string | null;
  actionType: string;
  actionLabel: string;
  details: string | null;
  roomNumber: string | null;
  guestName: string | null;
  performedByName: string;
  performedByRole: string;
  createdAt: string;
};

export function getActionBadgeStyle(actionType: string): string {
  switch (actionType) {
    case "CHECK_IN":
      return "border-[#cde0ad] bg-[#f2f6ea] text-[#496027]";
    case "CHECK_OUT":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "ROOM_SHIFT":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "CHARGE_ADDED":
    case "CHARGE_UPDATED":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "CHARGE_DELETED":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "RESERVATION":
      return "border-violet-200 bg-violet-50 text-violet-800";
    case "ROOM_STATUS":
    case "PENDING_CHECKIN":
    default:
      return "border-stone-200 bg-stone-100 text-stone-700";
  }
}
