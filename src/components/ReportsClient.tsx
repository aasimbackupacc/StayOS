"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  BedDouble,
  Building2,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DoorClosed,
  FileSpreadsheet,
  FileText,
  Globe,
  IndianRupee,
  KeyRound,
  Loader2,
  Percent,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Wallet,
} from "lucide-react";
import { formatDateShort, formatDateTime, formatINR } from "@/lib/utils";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { ReportsAnalytics } from "./ReportsAnalytics";
import { CustomSelect } from "@/components/CustomSelect";

export type ReportData = {
  organization?: {
    name: string;
    logoUrl: string | null;
  };
  summary: {
    totalRooms: number;
    occupiedRooms: number;
    occupancyPct: number;
    walkInBookings: number;
    otaBookings: number;
    paidRoomsSold: number;
    totalTariff: number;
    arr: number;
    checkIns: number;
    checkOuts: number;
    revenue: number;
    gstCollected: number;
  };
  hotelBreakdown: {
    id: string;
    name: string;
    code: string;
    city: string;
    totalRooms: number;
    occupiedRooms: number;
    occupancyPct: number;
    paidRoomsSold: number;
    totalTariff: number;
    checkIns: number;
    checkOuts: number;
    revenue: number;
    gstCollected: number;
  }[];
  stayLogs: {
    id: string;
    hotelName: string;
    roomNumber: string;
    tariff: number;
    extraService: number;
    extraServiceCount: number;
    bookingSource: string;
    checkinBy: string;
    checkoutBy: string | null;
    checkedInAt: string | null;
    checkedOutAt: string | null;
    status: string;
    createdAt: string;
  }[];
  recentInvoices: {
    id: string;
    invoiceNumber: string;
    hotelName: string;
    hotelCode: string;
    guestName: string;
    guestPhone: string;
    roomNumber: string;
    totalAmount: number;
    gstAmount: number;
    paymentMode: string;
    issuedAt: string;
  }[];
};

type StayLogRow = ReportData["stayLogs"][number];

type ReportSortKey =
  | "checkedInAt"
  | "hotelName"
  | "roomNumber"
  | "tariff"
  | "extraService"
  | "bookingSource"
  | "checkinBy"
  | "checkoutBy"
  | "checkedOutAt";

type SortDirection = "asc" | "desc";

type SortRule = {
  key: ReportSortKey;
  dir: SortDirection;
};

const SORT_OPTIONS: {
  key: ReportSortKey;
  label: string;
  shortLabel: string;
  defaultDir: SortDirection;
}[] = [
  {
    key: "hotelName",
    label: "Hotel Name (Manage Hotels)",
    shortLabel: "Hotel Name",
    defaultDir: "asc",
  },
  {
    key: "roomNumber",
    label: "Room Number",
    shortLabel: "Room No",
    defaultDir: "asc",
  },
  { key: "tariff", label: "Tariff", shortLabel: "Tariff", defaultDir: "desc" },
  {
    key: "extraService",
    label: "Extra Service",
    shortLabel: "Extra Service",
    defaultDir: "desc",
  },
  {
    key: "bookingSource",
    label: "Booking Source",
    shortLabel: "Source",
    defaultDir: "asc",
  },
  {
    key: "checkinBy",
    label: "Check-In By",
    shortLabel: "Checkin By",
    defaultDir: "asc",
  },
  {
    key: "checkedInAt",
    label: "Check-In Date & Time",
    shortLabel: "Checkin Time",
    defaultDir: "desc",
  },
  {
    key: "checkoutBy",
    label: "Check-Out By",
    shortLabel: "Checkout By",
    defaultDir: "asc",
  },
  {
    key: "checkedOutAt",
    label: "Check-Out Date & Time",
    shortLabel: "Checkout Time",
    defaultDir: "desc",
  },
];

const DEFAULT_SORT_RULES: SortRule[] = [{ key: "checkedInAt", dir: "desc" }];

const DATE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "all", label: "All Time" },
] as const;

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultSortDir(key: ReportSortKey): SortDirection {
  return SORT_OPTIONS.find((o) => o.key === key)?.defaultDir ?? "asc";
}

function compareStayLogByRule(
  a: StayLogRow,
  b: StayLogRow,
  rule: SortRule
): number {
  const dir = rule.dir === "asc" ? 1 : -1;
  switch (rule.key) {
    case "hotelName":
      return (
        a.hotelName.localeCompare(b.hotelName, undefined, {
          sensitivity: "base",
        }) * dir
      );
    case "roomNumber":
      return (
        a.roomNumber.localeCompare(b.roomNumber, undefined, {
          numeric: true,
          sensitivity: "base",
        }) * dir
      );
    case "tariff":
      return (a.tariff - b.tariff) * dir;
    case "extraService":
      return (a.extraService - b.extraService) * dir;
    case "bookingSource":
      return (
        a.bookingSource.localeCompare(b.bookingSource, undefined, {
          sensitivity: "base",
        }) * dir
      );
    case "checkinBy":
      return (
        a.checkinBy.localeCompare(b.checkinBy, undefined, {
          sensitivity: "base",
        }) * dir
      );
    case "checkoutBy":
      return (
        (a.checkoutBy ?? "Active Stay").localeCompare(
          b.checkoutBy ?? "Active Stay",
          undefined,
          { sensitivity: "base" }
        ) * dir
      );
    case "checkedOutAt": {
      const at = a.checkedOutAt ? new Date(a.checkedOutAt).getTime() : 0;
      const bt = b.checkedOutAt ? new Date(b.checkedOutAt).getTime() : 0;
      return (at - bt) * dir;
    }
    case "checkedInAt":
    default: {
      const at = a.checkedInAt
        ? new Date(a.checkedInAt).getTime()
        : new Date(a.createdAt).getTime();
      const bt = b.checkedInAt
        ? new Date(b.checkedInAt).getTime()
        : new Date(b.createdAt).getTime();
      return (at - bt) * dir;
    }
  }
}

function loadImageMeta(
  dataUrl: string
): Promise<{ width: number; height: number; ext: "png" | "jpeg" } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const lower = dataUrl.slice(0, 40).toLowerCase();
      const ext: "png" | "jpeg" =
        lower.includes("image/jpeg") || lower.includes("image/jpg")
          ? "jpeg"
          : "png";
      resolve({
        width: img.naturalWidth || 400,
        height: img.naturalHeight || 400,
        ext,
      });
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

const TABLE_HEAD_CLASS =
  "border-b border-stone-200 bg-[#f4f5f0] text-[10.5px] font-bold uppercase tracking-wider text-[#4b5149] [&_th]:border-r [&_th]:border-stone-200/90 [&_th:last-child]:border-r-0";
const TABLE_BODY_CLASS =
  "divide-y divide-stone-200/80 [&_td]:border-r [&_td]:border-stone-200/75 [&_td:last-child]:border-r-0";
const TABLE_ROW_CLASS =
  "odd:bg-white even:bg-[#fafaf8] transition-colors hover:bg-[#f2f6ea]/55";

function getSourceBadgeClass(source: string): string {
  const s = source.toLowerCase();
  if (s.includes("walk-in") || s.includes("tablet")) {
    return "border-[#d8e3c7] bg-[#f4f7ef] text-[#496027]";
  }
  if (
    s.includes("goibibo") ||
    s.includes("makemytrip") ||
    s.includes("booking") ||
    s.includes("airbnb") ||
    s.includes("agoda")
  ) {
    return "border-sky-200 bg-sky-50 text-sky-800";
  }
  return "border-stone-200 bg-stone-100 text-stone-700";
}

function SortHeaderButton({
  label,
  sortKey,
  sortRules,
  align = "left",
  onToggle,
}: {
  label: string;
  sortKey: ReportSortKey;
  sortRules: SortRule[];
  align?: "left" | "center" | "right";
  onToggle: (key: ReportSortKey, additive: boolean) => void;
}) {
  const ruleIdx = sortRules.findIndex((r) => r.key === sortKey);
  const activeRule = ruleIdx >= 0 ? sortRules[ruleIdx] : null;
  const alignClass =
    align === "right"
      ? "justify-end"
      : align === "center"
      ? "justify-center"
      : "justify-start";

  return (
    <button
      type="button"
      title="Click to sort • Shift+Click to add to multi-column sort"
      onClick={(e) => onToggle(sortKey, e.shiftKey)}
      className={`group inline-flex w-full items-center gap-1.5 ${alignClass} transition-colors hover:text-[#121312]`}
    >
      <span>{label}</span>
      {activeRule ? (
        <span className="inline-flex items-center gap-0.5">
          {activeRule.dir === "asc" ? (
            <ArrowUp className="h-3 w-3 shrink-0 text-[#648237]" />
          ) : (
            <ArrowDown className="h-3 w-3 shrink-0 text-[#648237]" />
          )}
          {sortRules.length > 1 && (
            <span className="inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#f2f6ea] px-1 text-[9px] font-bold text-[#496027]">
              {ruleIdx + 1}
            </span>
          )}
        </span>
      ) : (
        <ArrowUpDown className="h-3 w-3 shrink-0 text-stone-300 transition-colors group-hover:text-stone-500" />
      )}
    </button>
  );
}

export function ReportsClient({
  hotels,
  isAdmin,
  propertyName,
  organizationName,
  organizationLogo,
}: {
  hotels: { id: string; name: string; code: string }[];
  isAdmin: boolean;
  propertyName?: string;
  organizationName?: string;
  organizationLogo?: string | null;
}) {
  const [range, setRange] = useState("today");
  const [selectedDate, setSelectedDate] = useState(() => toYmd(new Date()));
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [calendarOpenInMenu, setCalendarOpenInMenu] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const dateDropdownRef = useRef<HTMLDivElement | null>(null);
  const [hotelId, setHotelId] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const sortDropdownRef = useRef<HTMLDivElement | null>(null);
  const [sortRules, setSortRules] = useState<SortRule[]>(DEFAULT_SORT_RULES);
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [filterHotelName, setFilterHotelName] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterStatus, setFilterStatus] = useState<
    "all" | "active" | "checked_out"
  >("all");
  const [filterCheckinBy, setFilterCheckinBy] = useState("");
  const [filterCheckoutBy, setFilterCheckoutBy] = useState("");
  const syncStatus = useRealtimeSync(() => setRefreshTick((t) => t + 1));

  useEffect(() => {
    if (!sortDropdownOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        sortDropdownRef.current &&
        !sortDropdownRef.current.contains(e.target as Node)
      ) {
        setSortDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [sortDropdownOpen]);

  function handleSortToggle(key: ReportSortKey, additive: boolean) {
    setSortRules((prev) => {
      const existingIdx = prev.findIndex((r) => r.key === key);
      if (additive) {
        if (existingIdx >= 0) {
          if (prev.length === 1) {
            const nextDir = prev[0].dir === "asc" ? "desc" : "asc";
            setSortDir(nextDir);
            return [{ key, dir: nextDir }];
          }
          return prev.filter((_, i) => i !== existingIdx);
        }
        return [...prev, { key, dir: sortDir }];
      }

      if (existingIdx === 0 && prev.length === 1) {
        const nextDir = prev[0].dir === "asc" ? "desc" : "asc";
        setSortDir(nextDir);
        return [{ key, dir: nextDir }];
      }
      const nextDir = getDefaultSortDir(key);
      setSortDir(nextDir);
      return [{ key, dir: nextDir }];
    });
  }

  function toggleSortCheckbox(key: ReportSortKey) {
    setSortRules((prev) => {
      const exists = prev.some((r) => r.key === key);
      if (exists) {
        if (prev.length <= 1) return prev;
        return prev.filter((r) => r.key !== key);
      }
      return [...prev, { key, dir: sortDir }];
    });
  }

  function applyGlobalSortDir(dir: SortDirection) {
    setSortDir(dir);
    setSortRules((prev) => prev.map((r) => ({ ...r, dir })));
  }

  function resetTableFilters() {
    setSortRules(DEFAULT_SORT_RULES);
    setSortDir("desc");
    setFilterHotelName("");
    setFilterSource("");
    setFilterStatus("all");
    setFilterCheckinBy("");
    setFilterCheckoutBy("");
  }

  const isDefaultSort =
    sortRules.length === 1 &&
    sortRules[0].key === "checkedInAt" &&
    sortRules[0].dir === "desc";

  const activeFilterCount =
    (filterHotelName ? 1 : 0) +
    (filterSource ? 1 : 0) +
    (filterStatus !== "all" ? 1 : 0) +
    (filterCheckinBy ? 1 : 0) +
    (filterCheckoutBy ? 1 : 0) +
    (isDefaultSort ? 0 : sortRules.length);

  const sortTriggerLabel = useMemo(() => {
    if (sortRules.length === 1) {
      return (
        SORT_OPTIONS.find((o) => o.key === sortRules[0].key)?.label ??
        "Sort By"
      );
    }
    const first =
      SORT_OPTIONS.find((o) => o.key === sortRules[0].key)?.shortLabel ??
      "Sort";
    return `${first} +${sortRules.length - 1} more`;
  }, [sortRules]);

  const sourceOptions = useMemo(() => {
    const logs = data?.stayLogs ?? [];
    return Array.from(new Set(logs.map((r) => r.bookingSource).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })
    );
  }, [data]);

  const hotelFilterOptions = useMemo(() => {
    const fromManaged = hotels.map((h) => h.name);
    const fromLogs = (data?.stayLogs ?? []).map((r) => r.hotelName);
    return Array.from(new Set([...fromManaged, ...fromLogs])).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
  }, [hotels, data]);

  const checkinByOptions = useMemo(() => {
    const logs = data?.stayLogs ?? [];
    return Array.from(
      new Set(logs.map((r) => r.checkinBy).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [data]);

  const checkoutByOptions = useMemo(() => {
    const logs = data?.stayLogs ?? [];
    return Array.from(
      new Set(
        logs.map((r) => r.checkoutBy).filter((v): v is string => Boolean(v))
      )
    ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [data]);

  const filteredStayLogs = useMemo(() => {
    const logs: StayLogRow[] = data?.stayLogs ?? [];
    const filtered = logs.filter((row) => {
      if (filterHotelName && row.hotelName !== filterHotelName) return false;
      if (filterSource && row.bookingSource !== filterSource) return false;
      if (filterStatus === "active" && row.checkoutBy !== null) return false;
      if (filterStatus === "checked_out" && row.checkoutBy === null)
        return false;
      if (filterCheckinBy && row.checkinBy !== filterCheckinBy) return false;
      if (filterCheckoutBy && row.checkoutBy !== filterCheckoutBy) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      for (const rule of sortRules) {
        const diff = compareStayLogByRule(a, b, rule);
        if (diff !== 0) return diff;
      }
      return 0;
    });
  }, [
    data,
    filterHotelName,
    filterSource,
    filterStatus,
    filterCheckinBy,
    filterCheckoutBy,
    sortRules,
  ]);

  useEffect(() => {
    if (!dateDropdownOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        dateDropdownRef.current &&
        !dateDropdownRef.current.contains(e.target as Node)
      ) {
        setDateDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [dateDropdownOpen]);

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(new Date(year, month, d));
    }
    return cells;
  }, [calendarMonth]);

  const activeDateLabel = useMemo(() => {
    if (range === "date" && selectedDate) {
      return formatDateShort(`${selectedDate}T00:00:00`);
    }
    return (
      DATE_PRESETS.find((p) => p.value === range)?.label ?? "Today"
    );
  }, [range, selectedDate]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (data === null) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      const params = new URLSearchParams({ range });
      if (range === "date" && selectedDate) {
        params.set("date", selectedDate);
      }
      if (hotelId) params.set("hotelId", hotelId);
      const res = await fetch(`/api/reports?${params.toString()}`);
      if (res.ok && active) {
        setData(await res.json());
      }
      if (active) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, selectedDate, hotelId, refreshTick]);

  function getExportScopeAndFilters() {
    const scopeLabel = hotelId
      ? hotels.find((h) => h.id === hotelId)?.name ?? "Selected Hotel"
      : `All Hotels (${hotels.length})`;
    const parts = [
      `Period: ${activeDateLabel}`,
      scopeLabel,
      `Records: ${filteredStayLogs.length}`,
    ];
    if (filterHotelName) parts.push(`Hotel Filter: ${filterHotelName}`);
    if (filterSource) parts.push(`Source: ${filterSource}`);
    if (filterStatus !== "all") {
      parts.push(
        `Status: ${filterStatus === "active" ? "Active Stay" : "Checked Out"}`
      );
    }
    if (filterCheckinBy) parts.push(`Checkin By: ${filterCheckinBy}`);
    if (filterCheckoutBy) parts.push(`Checkout By: ${filterCheckoutBy}`);
    return { scopeLabel, subtitle: parts.join("  •  ") };
  }

  async function exportExcel() {
    if (!data || !filteredStayLogs.length) return;
    const ExcelJSModule = await import("exceljs");
    const ExcelJS = ExcelJSModule.default ?? ExcelJSModule;
    const { scopeLabel, subtitle } = getExportScopeAndFilters();
    const orgName = data.organization?.name || "Duocore StayOS";
    const orgLogo = data.organization?.logoUrl ?? null;
    const logoMeta = orgLogo ? await loadImageMeta(orgLogo) : null;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = orgName;
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Stay Reports", {
      views: [{ state: "frozen", ySplit: 5 }],
    });

    const thinBorder = {
      top: { style: "thin" as const, color: { argb: "FFE2E0DA" } },
      left: { style: "thin" as const, color: { argb: "FFE2E0DA" } },
      bottom: { style: "thin" as const, color: { argb: "FFE2E0DA" } },
      right: { style: "thin" as const, color: { argb: "FFE2E0DA" } },
    };

    const colWidths = [11, 28, 12, 16, 20, 18, 16, 21, 16, 21];
    sheet.columns = colWidths.map((width) => ({ width }));

    // Executive Letterhead Header (Rows 1-2)
    if (orgLogo && logoMeta) {
      sheet.mergeCells("A1:A2");
      const logoCell = sheet.getCell("A1");
      logoCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFFFFF" },
      };
      logoCell.border = thinBorder;

      sheet.mergeCells("B1:J1");
      sheet.mergeCells("B2:J2");
    } else {
      sheet.mergeCells("A1:J1");
      sheet.mergeCells("A2:J2");
    }

    const brandTitleCell = sheet.getCell(orgLogo && logoMeta ? "B1" : "A1");
    brandTitleCell.value = orgName;
    brandTitleCell.font = {
      name: "Calibri",
      size: 16,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    brandTitleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF121312" },
    };
    brandTitleCell.alignment = {
      vertical: "middle",
      horizontal: "left",
      indent: 1,
    };
    sheet.getRow(1).height = 26;

    const brandSubCell = sheet.getCell(orgLogo && logoMeta ? "B2" : "A2");
    brandSubCell.value = "Stay Reports  •  Powered by Duocore StayOS";
    brandSubCell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFA8C673" },
    };
    brandSubCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF121312" },
    };
    brandSubCell.alignment = {
      vertical: "middle",
      horizontal: "left",
      indent: 1,
    };
    sheet.getRow(2).height = 19;

    if (orgLogo && logoMeta) {
      try {
        const imageId = workbook.addImage({
          base64: orgLogo,
          extension: logoMeta.ext,
        });
        const maxBox = 44;
        const aspect = logoMeta.width / Math.max(1, logoMeta.height);
        const w = aspect >= 1 ? maxBox : Math.round(maxBox * aspect);
        const h = aspect >= 1 ? Math.round(maxBox / aspect) : maxBox;
        sheet.addImage(imageId, {
          tl: { col: 0.14, row: 0.12 },
          ext: { width: w, height: h },
        });
      } catch {
        // Ignore malformed image embedding cleanly
      }
    }

    // Row 3: Period / Filter Metadata
    sheet.mergeCells("A3:J3");
    const metaCell = sheet.getCell("A3");
    metaCell.value = `${subtitle}  •  Generated: ${formatDateTime(new Date())}`;
    metaCell.font = {
      name: "Calibri",
      size: 10,
      color: { argb: "FF4B5149" },
    };
    metaCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF4F5F0" },
    };
    metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    metaCell.border = thinBorder;
    sheet.getRow(3).height = 20;

    sheet.getRow(4).height = 8;

    // Row 5: Table Headers
    const headers = [
      "SRNO",
      "Hotel Name",
      "Room No",
      "Tarif",
      "Extra Service",
      "Booking Source",
      "Checkin By",
      "Checkin Date & Time",
      "Checkout By",
      "Checkout Date & Time",
    ];
    const headerRow = sheet.getRow(5);
    headerRow.height = 24;
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = h;
      cell.font = {
        name: "Calibri",
        size: 10.5,
        bold: true,
        color: { argb: "FFFFFFFF" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF648237" },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          i === 0 || i === 2 || i === 5
            ? "center"
            : i === 3 || i === 4
            ? "right"
            : "left",
      };
      cell.border = thinBorder;
    });

    const currencyFmt = '"₹"#,##0.00';

    // Data Rows
    filteredStayLogs.forEach((row, idx) => {
      const excelRow = sheet.addRow([
        idx + 1,
        row.hotelName,
        row.roomNumber !== "—" ? `#${row.roomNumber}` : "—",
        row.tariff,
        row.extraService,
        row.bookingSource,
        row.checkinBy,
        row.checkedInAt ? formatDateTime(row.checkedInAt) : "—",
        row.checkoutBy ?? "Active Stay",
        row.checkedOutAt ? formatDateTime(row.checkedOutAt) : "—",
      ]);
      excelRow.height = 20;
      const isEven = idx % 2 === 1;
      excelRow.eachCell((cell, colNumber) => {
        cell.font = {
          name: "Calibri",
          size: 10,
          bold: colNumber === 2 || colNumber === 3 || colNumber === 4,
          color: {
            argb:
              colNumber === 9 && !row.checkoutBy ? "FF496027" : "FF121312",
          },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb:
              colNumber === 9 && !row.checkoutBy
                ? "FFF2F6EA"
                : isEven
                ? "FFFAFAF8"
                : "FFFFFFFF",
          },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal:
            colNumber === 1 || colNumber === 3 || colNumber === 6
              ? "center"
              : colNumber === 4 || colNumber === 5
              ? "right"
              : "left",
        };
        if (colNumber === 4 || colNumber === 5) {
          cell.numFmt = currencyFmt;
        }
        cell.border = thinBorder;
      });
    });

    // Total Row
    const totalTariff = filteredStayLogs.reduce((s, r) => s + r.tariff, 0);
    const totalExtra = filteredStayLogs.reduce((s, r) => s + r.extraService, 0);
    const totalRow = sheet.addRow([
      "",
      "Total",
      `${filteredStayLogs.length} stays`,
      totalTariff,
      totalExtra,
      "",
      "",
      "",
      "",
      "",
    ]);
    totalRow.height = 22;
    totalRow.eachCell((cell, colNumber) => {
      cell.font = {
        name: "Calibri",
        size: 10.5,
        bold: true,
        color: { argb: "FF121312" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF4F5F0" },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          colNumber === 3
            ? "center"
            : colNumber === 4 || colNumber === 5
            ? "right"
            : "left",
      };
      if (colNumber === 4 || colNumber === 5) {
        cell.numFmt = currencyFmt;
      }
      cell.border = thinBorder;
    });

    // Blank spacer
    sheet.addRow([]);

    // Dashboard Summary Section
    const summaryTitleRowNum = sheet.lastRow!.number + 1;
    sheet.mergeCells(`A${summaryTitleRowNum}:J${summaryTitleRowNum}`);
    const summaryTitleCell = sheet.getCell(`A${summaryTitleRowNum}`);
    summaryTitleCell.value = `${orgName} — Dashboard Summary  •  ${scopeLabel}  •  ${activeDateLabel}`;
    summaryTitleCell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FF121312" },
    };
    summaryTitleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF2F6EA" },
    };
    summaryTitleCell.alignment = {
      vertical: "middle",
      horizontal: "left",
      indent: 1,
    };
    summaryTitleCell.border = thinBorder;
    sheet.getRow(summaryTitleRowNum).height = 22;

    const summaryHeaders = [
      "Walk-in",
      "OTA",
      "Total Rooms",
      "Active Stay",
      "Total Paid Room Sold",
      "Tarif",
      "ARR",
      "Total Revenue",
      "GST Included",
      "Occupancy",
    ];
    const summaryHeadRow = sheet.addRow(summaryHeaders);
    summaryHeadRow.height = 21;
    summaryHeadRow.eachCell((cell) => {
      cell.font = {
        name: "Calibri",
        size: 9.5,
        bold: true,
        color: { argb: "FF4B5149" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF4F5F0" },
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = thinBorder;
    });

    const summaryValRow = sheet.addRow([
      data.summary.walkInBookings,
      data.summary.otaBookings,
      data.summary.totalRooms,
      data.summary.occupiedRooms,
      data.summary.paidRoomsSold,
      data.summary.totalTariff,
      data.summary.arr,
      data.summary.revenue,
      data.summary.gstCollected,
      data.summary.occupancyPct / 100,
    ]);
    summaryValRow.height = 24;
    summaryValRow.eachCell((cell, colNumber) => {
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: true,
        color: { argb: "FF121312" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFFFFF" },
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      if (colNumber >= 6 && colNumber <= 9) {
        cell.numFmt = currencyFmt;
      } else if (colNumber === 10) {
        cell.numFmt = "0%";
      }
      cell.border = thinBorder;
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const fileTag =
      range === "date" && selectedDate ? selectedDate : range;
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `duocore-stayos-reports-${fileTag}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportPdf() {
    if (!data || !filteredStayLogs.length) return;
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);

    const formatPdfAmount = (n: number) =>
      `INR ${n.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const { scopeLabel, subtitle } = getExportScopeAndFilters();
    const orgName = data.organization?.name || "Duocore StayOS";
    const orgLogo = data.organization?.logoUrl ?? null;
    const logoMeta = orgLogo ? await loadImageMeta(orgLogo) : null;

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Branded Letterhead Header Box
    doc.setFillColor(250, 250, 248);
    doc.setDrawColor(226, 224, 218);
    doc.roundedRect(14, 10, pageWidth - 28, 22, 2.5, 2.5, "FD");

    // Bottom olive accent strip
    doc.setFillColor(100, 130, 55);
    doc.rect(14, 31.3, pageWidth - 28, 0.7, "F");

    let textStartX = 19;
    if (orgLogo && logoMeta) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(214, 211, 205);
      doc.roundedRect(17, 12.5, 16, 16, 2, 2, "FD");

      try {
        const innerMax = 14;
        const aspect = logoMeta.width / Math.max(1, logoMeta.height);
        const w = aspect >= 1 ? innerMax : innerMax * aspect;
        const h = aspect >= 1 ? innerMax / aspect : innerMax;
        const imgX = 17 + (16 - w) / 2;
        const imgY = 12.5 + (16 - h) / 2;
        doc.addImage(
          orgLogo,
          logoMeta.ext === "jpeg" ? "JPEG" : "PNG",
          imgX,
          imgY,
          w,
          h
        );
        textStartX = 37;
      } catch {
        // Fallback if logo fails to render
      }
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(18, 19, 18);
    doc.text(orgName, textStartX, 18);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 130, 55);
    doc.text("STAY REPORTS  •  POWERED BY DUOCORE STAYOS", textStartX, 23);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(90, 95, 88);
    doc.text(subtitle, textStartX, 28);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(120, 124, 118);
    doc.text("GENERATED ON", pageWidth - 18, 17, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(18, 19, 18);
    doc.text(formatDateTime(new Date()), pageWidth - 18, 22, { align: "right" });

    const totalTariff = filteredStayLogs.reduce((s, r) => s + r.tariff, 0);
    const totalExtra = filteredStayLogs.reduce((s, r) => s + r.extraService, 0);

    autoTable(doc, {
      startY: 36,
      head: [
        [
          "SRNO",
          "Hotel Name",
          "Room No",
          "Tarif",
          "Extra Service",
          "Booking Source",
          "Checkin By",
          "Checkin Date & Time",
          "Checkout By",
          "Checkout Date & Time",
        ],
      ],
      body: filteredStayLogs.map((row, idx) => [
        String(idx + 1),
        row.hotelName,
        row.roomNumber !== "—" ? `#${row.roomNumber}` : "—",
        formatPdfAmount(row.tariff),
        row.extraServiceCount > 0
          ? `${formatPdfAmount(row.extraService)} (${row.extraServiceCount})`
          : formatPdfAmount(row.extraService),
        row.bookingSource,
        row.checkinBy,
        row.checkedInAt ? formatDateTime(row.checkedInAt) : "—",
        row.checkoutBy ?? "Active Stay",
        row.checkedOutAt ? formatDateTime(row.checkedOutAt) : "—",
      ]),
      foot: [
        [
          "",
          "Total",
          `${filteredStayLogs.length} stays`,
          formatPdfAmount(totalTariff),
          formatPdfAmount(totalExtra),
          "",
          "",
          "",
          "",
          "",
        ],
      ],
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [18, 19, 18],
        lineColor: [226, 224, 218],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [100, 130, 55],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7.5,
      },
      footStyles: {
        fillColor: [244, 245, 240],
        textColor: [18, 19, 18],
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [250, 250, 248],
      },
      columnStyles: {
        0: { halign: "center", cellWidth: 16 },
        2: { halign: "center", cellWidth: 18 },
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "center" },
      },
    });

    const getLastTableY = () =>
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 80;

    let nextY = getLastTableY() + 10;
    if (nextY + 34 > pageHeight - 14) {
      doc.addPage();
      nextY = 16;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(18, 19, 18);
    doc.text("Dashboard Summary", 14, nextY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90, 95, 88);
    doc.text(`${scopeLabel}  •  ${activeDateLabel}`, 14, nextY + 5);

    autoTable(doc, {
      startY: nextY + 8,
      head: [
        [
          "Walk-in",
          "OTA",
          "Total Rooms",
          "Active Stay",
          "Paid Room Sold",
          "Tarif",
          "ARR",
          "Total Revenue",
          "Occupancy",
        ],
      ],
      body: [
        [
          String(data.summary.walkInBookings),
          String(data.summary.otaBookings),
          String(data.summary.totalRooms),
          String(data.summary.occupiedRooms),
          String(data.summary.paidRoomsSold),
          formatPdfAmount(data.summary.totalTariff),
          formatPdfAmount(data.summary.arr),
          `${formatPdfAmount(data.summary.revenue)}\nIncludes ${formatPdfAmount(
            data.summary.gstCollected
          )} GST`,
          `${data.summary.occupancyPct}%`,
        ],
      ],
      theme: "grid",
      styles: {
        fontSize: 9,
        fontStyle: "bold",
        cellPadding: 3,
        textColor: [18, 19, 18],
        lineColor: [226, 224, 218],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [244, 245, 240],
        textColor: [75, 81, 73],
        fontStyle: "bold",
        fontSize: 8,
      },
    });

    const totalPages = doc.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
      doc.setPage(page);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 115);
      doc.text(
        `Page ${page} of ${totalPages}`,
        pageWidth - 14,
        pageHeight - 8,
        { align: "right" }
      );
    }

    const fileTag =
      range === "date" && selectedDate ? selectedDate : range;
    doc.save(`duocore-stayos-reports-${fileTag}.pdf`);
  }

  const displayOrgName =
    data?.organization?.name || organizationName || "Duocore StayOS";
  const displayOrgLogo = data?.organization?.logoUrl ?? organizationLogo ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          {isAdmin &&
            (displayOrgLogo ? (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-white p-1 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={displayOrgLogo}
                  alt={displayOrgName}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] shadow-xs">
                <Building2 className="h-6 w-6" />
              </div>
            ))}
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-[#121312] sm:text-2xl">
              {isAdmin ? (
                <>
                  {displayOrgName}{" "}
                  <span className="font-semibold text-[#648237]">
                    (Admin Panel)
                  </span>
                </>
              ) : (
                `Property Report — ${propertyName || "Assigned Hotel"}`
              )}
            </h1>
            {!isAdmin && (
              <p className="mt-0.5 text-sm text-[#5a5f58]">
                Single-property performance, occupancy, GST revenue &amp; exports.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold shadow-2xs ${
              syncStatus === "live"
                ? "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            {refreshing ? (
              <Loader2 className="h-3 w-3 animate-spin text-[#648237]" />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${
                  syncStatus === "live"
                    ? "animate-pulse bg-[#7c9a4d]"
                    : "bg-amber-500"
                }`}
              />
            )}
            {refreshing
              ? "Updating..."
              : syncStatus === "live"
              ? "Live Sync"
              : "Syncing..."}
          </span>

          {isAdmin && (
            <CustomSelect
              value={hotelId}
              onChange={setHotelId}
              icon={<Building2 className="h-3.5 w-3.5 text-[#648237]" />}
              size="md"
              className="min-w-[165px]"
              ariaLabel="Filter reports by hotel"
              options={[
                { value: "", label: `All Hotels (${hotels.length})` },
                ...hotels.map((h) => ({ value: h.id, label: h.name })),
              ]}
            />
          )}

          {/* Date Range + Calendar Popover Dropdown */}
          <div ref={dateDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setDateDropdownOpen((o) => !o);
                if (range === "date") setCalendarOpenInMenu(true);
              }}
              className={`inline-flex h-9 items-center gap-2 rounded-xl border bg-white px-3.5 text-xs font-semibold text-[#121312] shadow-2xs transition ${
                dateDropdownOpen || range === "date"
                  ? "border-[#648237] ring-1 ring-[#648237]/20"
                  : "border-stone-300 hover:border-stone-400"
              }`}
            >
              <Calendar className="h-3.5 w-3.5 text-[#648237]" />
              <span>{activeDateLabel}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-stone-500 transition-transform ${
                  dateDropdownOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {dateDropdownOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-stone-200 bg-white p-2 shadow-xl sm:left-auto sm:right-0">
                <div className="space-y-0.5">
                  {DATE_PRESETS.map((preset) => {
                    const isActive = range === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          setRange(preset.value);
                          setCalendarOpenInMenu(false);
                          setDateDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                          isActive
                            ? "bg-[#f2f6ea] font-bold text-[#496027]"
                            : "font-medium text-stone-700 hover:bg-stone-50"
                        }`}
                      >
                        <span>{preset.label}</span>
                        {isActive && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>

                <div className="my-2 border-t border-stone-100" />

                <button
                  type="button"
                  onClick={() => setCalendarOpenInMenu((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    calendarOpenInMenu || range === "date"
                      ? "border-[#cde0ad] bg-[#f2f6ea] text-[#496027]"
                      : "border-stone-200 bg-[#fafaf8] text-[#121312] hover:bg-stone-100"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays className="h-3.5 w-3.5 text-[#648237]" />
                    Calendar (Pick Date)
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      calendarOpenInMenu ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {calendarOpenInMenu && (
                  <div className="mt-2 rounded-xl border border-stone-200 bg-[#fafaf8] p-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                          )
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                        aria-label="Previous month"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-xs font-bold text-[#121312]">
                        {calendarMonth.toLocaleString("en-IN", {
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                          )
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                        aria-label="Next month"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold uppercase text-stone-400">
                      {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {calendarDays.map((day, idx) => {
                        if (!day) {
                          return <div key={`empty-${idx}`} className="h-7" />;
                        }
                        const ymd = toYmd(day);
                        const isSelected =
                          range === "date" && selectedDate === ymd;
                        const isToday = ymd === toYmd(new Date());
                        return (
                          <button
                            key={ymd}
                            type="button"
                            onClick={() => {
                              setSelectedDate(ymd);
                              setRange("date");
                              setDateDropdownOpen(false);
                            }}
                            className={`inline-flex h-7 w-full items-center justify-center rounded-lg text-[11px] font-semibold transition ${
                              isSelected
                                ? "bg-[#648237] font-bold text-white shadow-2xs"
                                : isToday
                                ? "border border-[#648237] bg-white font-bold text-[#496027]"
                                : "text-stone-700 hover:bg-white hover:shadow-2xs"
                            }`}
                          >
                            {day.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {loading || !data ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-[#648237]" />
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Walk-in</span>
                <UserCheck className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {data.summary.walkInBookings}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                Direct &amp; tablet check-ins
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>OTA</span>
                <Globe className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {data.summary.otaBookings}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                MMT, Goibibo, Booking, Airbnb
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Total Rooms</span>
                <BedDouble className="h-4 w-4 text-stone-600" />
              </div>
              <p className="mt-2 font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {data.summary.totalRooms}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                Active room inventory
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Active Stay</span>
                <DoorClosed className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {data.summary.occupiedRooms}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                Currently checked in
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Total Paid Room Sold</span>
                <KeyRound className="h-4 w-4 shrink-0 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {data.summary.paidRoomsSold}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                Active &amp; checked-out rooms
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Tarif</span>
                <Wallet className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 truncate font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {formatINR(data.summary.totalTariff)}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                Total tariff across stays
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>ARR</span>
                <TrendingUp className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 truncate font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {formatINR(data.summary.arr)}
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                Average Room Rate / night
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Total Revenue</span>
                <IndianRupee className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 truncate font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {formatINR(data.summary.revenue)}
              </p>
              <p className="mt-1 truncate text-[11px] text-stone-500 sm:text-xs">
                Includes {formatINR(data.summary.gstCollected)} GST
              </p>
            </div>

            <div className="col-span-2 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:col-span-1 sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Occupancy</span>
                <Percent className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-lg font-bold text-[#121312] sm:text-2xl">
                {data.summary.occupancyPct}%
              </p>
              <p className="mt-1 text-[11px] text-stone-500 sm:text-xs">
                {data.summary.occupiedRooms} / {data.summary.totalRooms} rooms
                occupied
              </p>
            </div>
          </div>

          {/* Dynamic Front Desk Stay Reports */}
          <div className="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-stone-200 bg-[#fafaf7] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="h-4 w-4 text-[#648237]" />
                <h2 className="text-sm font-bold text-[#121312]">Reports</h2>
                <span className="rounded-full border border-[#d8e3c7] bg-[#f2f6ea] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#536c2c]">
                  {filteredStayLogs.length}
                  {filteredStayLogs.length !== data.stayLogs.length
                    ? ` / ${data.stayLogs.length}`
                    : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetTableFilters}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-600 shadow-2xs transition hover:bg-stone-50 hover:text-[#121312]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}

                <button
                  type="button"
                  onClick={exportExcel}
                  disabled={!filteredStayLogs.length}
                  title="Download styled Excel workbook (.xlsx) matching filters"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] px-3 py-1.5 text-xs font-semibold text-[#496027] shadow-2xs transition hover:bg-[#e7efd9] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#648237]" />
                  <span>Export Excel</span>
                </button>

                <button
                  type="button"
                  onClick={exportPdf}
                  disabled={!filteredStayLogs.length}
                  title="Download filtered Reports table as PDF"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#121312] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FileText className="h-3.5 w-3.5 text-[#b6d483]" />
                  <span>Export PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFilters((s) => !s)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-2xs transition ${
                    showFilters || activeFilterCount > 0
                      ? "border-[#648237] bg-[#f2f6ea] text-[#496027]"
                      : "border-stone-300 bg-white text-[#121312] hover:bg-stone-50"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#648237] px-1 text-[10px] font-bold text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {showFilters && (
              <div className="border-b border-stone-200 bg-[#f9faf7] px-5 py-3.5">
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
                  <div ref={sortDropdownRef} className="relative">
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Sort By
                    </label>
                    <button
                      type="button"
                      onClick={() => setSortDropdownOpen((o) => !o)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-xs font-semibold text-[#121312] shadow-2xs transition ${
                        sortDropdownOpen
                          ? "border-[#648237] ring-1 ring-[#648237]/20"
                          : "border-stone-300 hover:border-stone-400"
                      }`}
                    >
                      <span className="truncate">{sortTriggerLabel}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-stone-500 transition-transform ${
                          sortDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {sortDropdownOpen && (
                      <div className="absolute left-0 top-full z-30 mt-1.5 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg">
                        {SORT_OPTIONS.map((opt) => {
                          const checkedIdx = sortRules.findIndex(
                            (r) => r.key === opt.key
                          );
                          const isChecked = checkedIdx >= 0;
                          return (
                            <label
                              key={opt.key}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                                isChecked
                                  ? "bg-[#f2f6ea] font-semibold text-[#496027]"
                                  : "font-medium text-stone-700 hover:bg-stone-50"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSortCheckbox(opt.key)}
                                  className="h-3.5 w-3.5 rounded border-stone-300 accent-[#648237]"
                                />
                                <span>{opt.label}</span>
                              </span>
                              {isChecked && sortRules.length > 1 && (
                                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#496027] shadow-2xs">
                                  {checkedIdx + 1}
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Order
                    </label>
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-stone-300 bg-white p-1">
                      <button
                        type="button"
                        onClick={() => applyGlobalSortDir("asc")}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                          sortDir === "asc"
                            ? "bg-[#648237] text-white shadow-2xs"
                            : "text-stone-600 hover:bg-stone-100"
                        }`}
                      >
                        <ArrowUp className="h-3 w-3" />
                        Asc
                      </button>
                      <button
                        type="button"
                        onClick={() => applyGlobalSortDir("desc")}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                          sortDir === "desc"
                            ? "bg-[#648237] text-white shadow-2xs"
                            : "text-stone-600 hover:bg-stone-100"
                        }`}
                      >
                        <ArrowDown className="h-3 w-3" />
                        Desc
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Hotel Name
                    </label>
                    <CustomSelect
                      value={filterHotelName}
                      onChange={setFilterHotelName}
                      size="md"
                      className="w-full"
                      ariaLabel="Filter by hotel name"
                      options={[
                        { value: "", label: "All Hotels" },
                        ...hotelFilterOptions.map((name) => ({
                          value: name,
                          label: name,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Booking Source
                    </label>
                    <CustomSelect
                      value={filterSource}
                      onChange={setFilterSource}
                      size="md"
                      className="w-full"
                      ariaLabel="Filter by booking source"
                      options={[
                        { value: "", label: "All Sources" },
                        ...sourceOptions.map((src) => ({
                          value: src,
                          label: src,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Stay Status
                    </label>
                    <CustomSelect
                      value={filterStatus}
                      onChange={(val) =>
                        setFilterStatus(
                          val as "all" | "active" | "checked_out"
                        )
                      }
                      size="md"
                      className="w-full"
                      ariaLabel="Filter by stay status"
                      options={[
                        { value: "all", label: "All Stays" },
                        { value: "active", label: "Active Stay" },
                        { value: "checked_out", label: "Checked Out" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Checkin By
                    </label>
                    <CustomSelect
                      value={filterCheckinBy}
                      onChange={setFilterCheckinBy}
                      size="md"
                      className="w-full"
                      ariaLabel="Filter by check-in staff"
                      options={[
                        { value: "", label: "All Staff" },
                        ...checkinByOptions.map((name) => ({
                          value: name,
                          label: name,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Checkout By
                    </label>
                    <CustomSelect
                      value={filterCheckoutBy}
                      onChange={setFilterCheckoutBy}
                      size="md"
                      className="w-full"
                      ariaLabel="Filter by check-out staff"
                      options={[
                        { value: "", label: "All Staff" },
                        ...checkoutByOptions.map((name) => ({
                          value: name,
                          label: name,
                        })),
                      ]}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-b-2xl">
              <table className="w-full border-collapse text-left text-xs">
                <thead className={TABLE_HEAD_CLASS}>
                  <tr>
                    <th className="w-16 whitespace-nowrap px-4 py-3.5 text-center">
                      SRNO
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      <SortHeaderButton
                        label="Hotel Name"
                        sortKey="hotelName"
                        sortRules={sortRules}
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5 text-center">
                      <SortHeaderButton
                        label="Room No"
                        sortKey="roomNumber"
                        sortRules={sortRules}
                        align="center"
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5 text-right">
                      <SortHeaderButton
                        label="Tarif"
                        sortKey="tariff"
                        sortRules={sortRules}
                        align="right"
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5 text-right">
                      <SortHeaderButton
                        label="Extra Service"
                        sortKey="extraService"
                        sortRules={sortRules}
                        align="right"
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5 text-center">
                      <SortHeaderButton
                        label="Booking Source"
                        sortKey="bookingSource"
                        sortRules={sortRules}
                        align="center"
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      <SortHeaderButton
                        label="Checkin By"
                        sortKey="checkinBy"
                        sortRules={sortRules}
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      <SortHeaderButton
                        label="Checkin Date & Time"
                        sortKey="checkedInAt"
                        sortRules={sortRules}
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      <SortHeaderButton
                        label="Checkout By"
                        sortKey="checkoutBy"
                        sortRules={sortRules}
                        onToggle={handleSortToggle}
                      />
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      <SortHeaderButton
                        label="Checkout Date & Time"
                        sortKey="checkedOutAt"
                        sortRules={sortRules}
                        onToggle={handleSortToggle}
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className={TABLE_BODY_CLASS}>
                  {filteredStayLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-5 py-10 text-center text-xs text-stone-500"
                      >
                        {data.stayLogs.length === 0
                          ? "No check-ins or check-outs recorded in this period yet."
                          : "No matching stay records for the selected filters."}
                      </td>
                    </tr>
                  ) : (
                    filteredStayLogs.map((row, idx) => (
                      <tr key={row.id} className={TABLE_ROW_CLASS}>
                        <td className="px-4 py-3.5 text-center font-mono text-[11px] font-semibold text-stone-400">
                          {idx + 1}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#121312]">
                          {row.hotelName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center">
                          <span className="inline-flex items-center rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#121312]">
                            {row.roomNumber !== "—" ? `#${row.roomNumber}` : "—"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[#121312]">
                          {formatINR(row.tariff)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums">
                          <span
                            className={
                              row.extraService > 0
                                ? "font-semibold text-[#121312]"
                                : "text-stone-400"
                            }
                          >
                            {formatINR(row.extraService)}
                          </span>
                          {row.extraServiceCount > 0 && (
                            <span className="ml-1.5 inline-flex items-center rounded-full bg-stone-100 px-1.5 py-0.2 text-[10px] font-semibold text-stone-600">
                              {row.extraServiceCount}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getSourceBadgeClass(
                              row.bookingSource
                            )}`}
                          >
                            {row.bookingSource}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#121312]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#648237]" />
                            {row.checkinBy}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] tabular-nums text-stone-600">
                          {row.checkedInAt
                            ? formatDateTime(row.checkedInAt)
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          {row.checkoutBy ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#121312]">
                              <span className="h-1.5 w-1.5 rounded-full bg-stone-400" />
                              {row.checkoutBy}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-[#d8e3c7] bg-[#f2f6ea] px-2.5 py-0.5 text-[10px] font-bold text-[#496027]">
                              Active Stay
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] tabular-nums text-stone-600">
                          {row.checkedOutAt ? (
                            formatDateTime(row.checkedOutAt)
                          ) : (
                            <span className="text-stone-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Analytics Charts & Insights */}
          <ReportsAnalytics data={data} isAdmin={isAdmin} />
        </>
      )}
    </div>
  );
}
