'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  getCurrentUser,
  getProfiles,
  getTrainingEvents,
  createTrainingEvent,
  updateTrainingEvent,
  deleteTrainingEvent,
} from '@/lib/supabase/actions';
import { Header } from '@/components/layout/header';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import {
  Calendar as CalendarIcon,
  Clock,
  PlusCircle,
  Video,
  MapPin,
  ChevronRight,
  ChevronLeft,
  Search,
  Edit2,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  BookOpen,
  Users,
  List,
  Grid,
  DollarSign,
} from 'lucide-react';
import {
  TrainingEvent,
  TrainingEventType,
  DeliveryMode,
  TrainingEventStatus,
  Profile,
} from '@/lib/types/database';

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const ARABIC_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function timeToMinutes(t: string): number {
  const [h, m] = (t || '00:00').split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

function minutesToTimeStr(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatTimeArabic(t: string): string {
  const [hRaw, mRaw] = (t || '00:00').split(':').map((n) => parseInt(n, 10) || 0);
  const period = hRaw >= 12 ? 'م' : 'ص';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, '0')} ${period}`;
}

function formatDateStr(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isDateInRange(targetDate: string, startDate: string, endDate: string): boolean {
  const effectiveEnd = endDate && endDate >= startDate ? endDate : startDate;
  return targetDate >= startDate && targetDate <= effectiveEnd;
}

export default function TrainingCalendarPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [events, setEvents] = useState<TrainingEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Today string
  const todayObj = new Date();
  const todayStr = formatDateStr(
    todayObj.getFullYear(),
    todayObj.getMonth(),
    todayObj.getDate()
  );

  // Calendar Navigation & Selection
  const [viewYear, setViewYear] = useState<number>(todayObj.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(todayObj.getMonth()); // 0 - 11
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<'calendar' | 'timeline'>('calendar');

  // Filters
  const [typeFilter, setTypeFilter] = useState<'all' | TrainingEventType>('all');
  const [modeFilter, setModeFilter] = useState<'all' | DeliveryMode>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<TrainingEventType>('course');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('online');
  const [locationOrLink, setLocationOrLink] = useState('');
  const [price, setPrice] = useState<number | ''>(0);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('18:00');
  const [instructorId, setInstructorId] = useState('');
  const [instructorName, setInstructorName] = useState('');
  const [capacity, setCapacity] = useState<number | ''>('');
  const [status, setStatus] = useState<TrainingEventStatus>('scheduled');
  const [submitting, setSubmitting] = useState(false);

  // Delete Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [u, pr, evs] = await Promise.all([
        getCurrentUser(),
        getProfiles(),
        getTrainingEvents(),
      ]);
      setCurrentUser(u);
      setProfiles(pr);
      setEvents(evs);

      if (pr.length > 0 && !instructorId) {
        setInstructorId(u?.id || pr[0].id);
        setInstructorName(u?.full_name || pr[0].full_name);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (typeFilter !== 'all' && ev.event_type !== typeFilter) return false;
      if (modeFilter !== 'all' && ev.delivery_mode !== modeFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.description || '').toLowerCase().includes(q) ||
        (ev.instructor_name || '').toLowerCase().includes(q) ||
        (ev.location_or_link || '').toLowerCase().includes(q)
      );
    });
  }, [events, typeFilter, modeFilter, searchQuery]);

  // Events on the selected day (excluding cancelled when checking free slots)
  const selectedDayEvents = useMemo(() => {
    return filteredEvents.filter((ev) => isDateInRange(selectedDate, ev.start_date, ev.end_date));
  }, [filteredEvents, selectedDate]);

  // Compute free time slots between 09:00 and 22:00 for the selected day
  const selectedDayFreeSlots = useMemo(() => {
    const DAY_START = 9 * 60; // 09:00
    const DAY_END = 22 * 60; // 22:00

    const activeOnDay = events
      .filter(
        (ev) =>
          ev.status !== 'cancelled' && isDateInRange(selectedDate, ev.start_date, ev.end_date)
      )
      .map((ev) => ({
        start: Math.max(DAY_START, timeToMinutes(ev.start_time)),
        end: Math.min(DAY_END, timeToMinutes(ev.end_time)),
      }))
      .filter((interval) => interval.end > interval.start)
      .sort((a, b) => a.start - b.start);

    if (activeOnDay.length === 0) {
      return [{ start: '09:00', end: '22:00', isFullDay: true }];
    }

    // Merge overlapping intervals
    const merged: { start: number; end: number }[] = [];
    for (const iv of activeOnDay) {
      if (merged.length === 0 || iv.start > merged[merged.length - 1].end) {
        merged.push({ ...iv });
      } else {
        merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, iv.end);
      }
    }

    const free: { start: string; end: string; isFullDay: boolean }[] = [];
    let cursor = DAY_START;
    for (const busy of merged) {
      if (busy.start - cursor >= 60) {
        free.push({
          start: minutesToTimeStr(cursor),
          end: minutesToTimeStr(busy.start),
          isFullDay: false,
        });
      }
      cursor = Math.max(cursor, busy.end);
    }
    if (DAY_END - cursor >= 60) {
      free.push({
        start: minutesToTimeStr(cursor),
        end: minutesToTimeStr(DAY_END),
        isFullDay: false,
      });
    }
    return free;
  }, [events, selectedDate]);

  // Live time conflict detection inside modal
  const conflictingEvents = useMemo(() => {
    if (!startDate || !startTime || !endTime) return [];
    const reqStartMins = timeToMinutes(startTime);
    const reqEndMins = timeToMinutes(endTime);
    const reqEndDate = endDate >= startDate ? endDate : startDate;

    return events.filter((ev) => {
      if (editingId && ev.id === editingId) return false;
      if (ev.status === 'cancelled') return false;
      const evEndDate = ev.end_date >= ev.start_date ? ev.end_date : ev.start_date;
      const datesOverlap = startDate <= evEndDate && reqEndDate >= ev.start_date;
      if (!datesOverlap) return false;

      const evStartMins = timeToMinutes(ev.start_time);
      const evEndMins = timeToMinutes(ev.end_time);
      return reqStartMins < evEndMins && reqEndMins > evStartMins;
    });
  }, [events, editingId, startDate, endDate, startTime, endTime]);

  // Calendar grid days for viewYear & viewMonth
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: { day: number | null; dateStr: string | null }[] = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push({ day: null, dateStr: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, dateStr: formatDateStr(viewYear, viewMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  // Monthly busy vs free days stats
  const monthStats = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    let busyDaysCount = 0;
    const monthEventsSet = new Set<string>();

    for (let d = 1; d <= daysInMonth; d++) {
      const ds = formatDateStr(viewYear, viewMonth, d);
      const dayEvs = events.filter(
        (ev) => ev.status !== 'cancelled' && isDateInRange(ds, ev.start_date, ev.end_date)
      );
      if (dayEvs.length > 0) {
        busyDaysCount++;
        dayEvs.forEach((e) => monthEventsSet.add(e.id));
      }
    }

    const monthEvents = events.filter((e) => monthEventsSet.has(e.id));
    return {
      totalMonthEvents: monthEvents.length,
      onlineCount: monthEvents.filter((e) => e.delivery_mode === 'online').length,
      inPersonCount: monthEvents.filter((e) => e.delivery_mode === 'in_person').length,
      busyDaysCount,
      freeDaysCount: daysInMonth - busyDaysCount,
    };
  }, [events, viewYear, viewMonth]);

  if (loading || !currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-[#7c3aed] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isManager = currentUser.role === 'manager';

  const formatMoney = (amount: number) =>
    amount === 0
      ? 'مجانية'
      : new Intl.NumberFormat('ar-SA').format(amount) + ' ر.س';

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToToday = () => {
    setViewYear(todayObj.getFullYear());
    setViewMonth(todayObj.getMonth());
    setSelectedDate(todayStr);
  };

  const handleOpenCreate = (
    type: TrainingEventType,
    presetDate?: string,
    presetStartTime?: string,
    presetEndTime?: string
  ) => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setEventType(type);
    setDeliveryMode('online');
    setLocationOrLink('');
    setPrice(type === 'workshop' ? 250 : 950);
    const d = presetDate || selectedDate || todayStr;
    setStartDate(d);
    setEndDate(d);
    setStartTime(presetStartTime || '16:00');
    setEndTime(presetEndTime || (presetStartTime ? minutesToTimeStr(Math.min(22 * 60, timeToMinutes(presetStartTime) + 120)) : '18:00'));
    setInstructorId(currentUser.id);
    setInstructorName(currentUser.full_name);
    setCapacity('');
    setStatus('scheduled');
    setModalOpen(true);
  };

  const handleOpenEdit = (ev: TrainingEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description || '');
    setEventType(ev.event_type);
    setDeliveryMode(ev.delivery_mode);
    setLocationOrLink(ev.location_or_link || '');
    setPrice(ev.price);
    setStartDate(ev.start_date);
    setEndDate(ev.end_date || ev.start_date);
    setStartTime(ev.start_time);
    setEndTime(ev.end_time);
    setInstructorId(ev.instructor_id || '');
    setInstructorName(ev.instructor_name || ev.instructor?.full_name || '');
    setCapacity(ev.capacity ?? '');
    setStatus(ev.status);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate || !startTime || !endTime) return;

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        event_type: eventType,
        delivery_mode: deliveryMode,
        location_or_link: locationOrLink.trim() || null,
        price: Number(price) || 0,
        start_date: startDate,
        end_date: endDate >= startDate ? endDate : startDate,
        start_time: startTime,
        end_time: endTime,
        instructor_id: instructorId || null,
        instructor_name: instructorName.trim() || null,
        capacity: capacity !== '' ? Number(capacity) : null,
        status,
      };

      if (editingId) {
        await updateTrainingEvent(editingId, payload);
      } else {
        await createTrainingEvent(payload);
      }

      // Focus calendar on the added/edited event date
      const [y, m] = startDate.split('-').map((n) => parseInt(n, 10));
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
      setSelectedDate(startDate);
      setModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setSubmitting(true);
    try {
      await deleteTrainingEvent(deleteTargetId);
      setDeleteModalOpen(false);
      setDeleteTargetId(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const formatSelectedDateArabic = (ds: string) => {
    const [y, m, d] = ds.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return ds;
    const dt = new Date(y, m - 1, d);
    return `${ARABIC_WEEKDAYS[dt.getDay()]}، ${d} ${ARABIC_MONTHS[m - 1]} ${y}`;
  };

  const renderStatusBadge = (s: TrainingEventStatus) => {
    if (s === 'completed') {
      return (
        <Badge variant="emerald" size="sm">
          مكتملة
        </Badge>
      );
    }
    if (s === 'ongoing') {
      return (
        <Badge variant="blue" size="sm">
          جارية الآن
        </Badge>
      );
    }
    if (s === 'cancelled') {
      return (
        <Badge variant="rose" size="sm">
          ملغاة
        </Badge>
      );
    }
    return (
      <Badge variant="purple" size="sm">
        مجدولة
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <Header currentUser={currentUser} />

      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
        <div>
          <h2 className="text-xl font-extrabold text-[#18181c] flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-[#7c3aed]" />
            <span>كالندر الدورات التدريبية وورش العمل</span>
          </h2>
          <p className="text-xs text-[#8a94a6] mt-0.5">
            تنظيم مواعيد الدورات والورش (أونلاين وحضوري)، عرض الأوقات المحجوزة والخالية لترتيب خطة الفريق بوضوح
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={() => handleOpenCreate('course')}
            variant="primary"
            size="md"
            icon={<PlusCircle className="w-4 h-4 text-amber-300" />}
          >
            إضافة دورة تدريبية
          </Button>

          <Button
            onClick={() => handleOpenCreate('workshop')}
            variant="secondary"
            size="md"
            icon={<Sparkles className="w-4 h-4 text-[#7c3aed]" />}
          >
            إضافة ورشة عمل
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
          <div className="flex items-center justify-between text-[#8a94a6] mb-2">
            <span className="text-xs font-bold text-[#627084]">
              برامج {ARABIC_MONTHS[viewMonth]} {viewYear}
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#f5f0ff] text-[#7c3aed] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#18181c]">
            {monthStats.totalMonthEvents} برامج
          </p>
          <p className="text-[11px] text-[#8a94a6] mt-1">
            {monthStats.onlineCount} أونلاين • {monthStats.inPersonCount} حضوري
          </p>
        </div>

        <div className="bg-emerald-50/50 p-5 rounded-3xl border border-emerald-200 shadow-xs">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-xs font-bold">الأيام الخالية المتاحة</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-900">
            {monthStats.freeDaysCount} يوم
          </p>
          <p className="text-[11px] text-emerald-700 mt-1">
            خالية تماماً وجاهزة لجدولة دورات أو ورش جديدة
          </p>
        </div>

        <div className="bg-[#faf5ff] p-5 rounded-3xl border border-[#e9d5ff] shadow-xs">
          <div className="flex items-center justify-between text-[#7c3aed] mb-2">
            <span className="text-xs font-bold text-[#581c87]">الأيام المحجوزة بالدورات</span>
            <div className="w-8 h-8 rounded-xl bg-purple-100 text-[#7c3aed] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#18181c]">
            {monthStats.busyDaysCount} يوم
          </p>
          <p className="text-[11px] text-[#7c3aed] font-medium mt-1">
            تشمل الدورات الممتدة وورش العمل اليومية
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
          <div className="flex items-center justify-between text-[#8a94a6] mb-2">
            <span className="text-xs font-bold text-[#627084]">إجمالي الخطة المسجلة</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#18181c]">{events.length} فعاليات</p>
          <p className="text-[11px] text-[#8a94a6] mt-1">
            {events.filter((e) => e.price === 0).length} مجانية •{' '}
            {events.filter((e) => e.price > 0).length} مدفوعة
          </p>
        </div>
      </div>

      {/* Controls Bar: View Switcher + Filters + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-3xl border border-[#f1f3f7] shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Calendar vs Timeline */}
          <div className="flex items-center bg-[#f4f7fb] p-1 rounded-2xl border border-[#e2e8f0]">
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'calendar'
                  ? 'bg-[#18181c] text-white shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>التقويم الشهري</span>
            </button>
            <button
              onClick={() => setViewMode('timeline')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'timeline'
                  ? 'bg-[#18181c] text-white shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>الخطة الزمنية ({filteredEvents.length})</span>
            </button>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TrainingEventType)}
            className="px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-white font-bold text-[#18181c]"
          >
            <option value="all">دورات وورش (الكل)</option>
            <option value="course">دورات تدريبية فقط</option>
            <option value="workshop">ورش عمل فقط</option>
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'all' | DeliveryMode)}
            className="px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-white font-bold text-[#18181c]"
          >
            <option value="all">أونلاين وحضوري</option>
            <option value="online">أونلاين (عن بُعد)</option>
            <option value="in_person">حضوري</option>
          </select>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8a94a6]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم الدورة، المدرب، المكان..."
            className="pr-9 pl-4 py-2 rounded-xl border border-[#e2e8f0] focus:outline-none focus:ring-1 focus:ring-[#7c3aed] text-xs bg-[#f8fafd] w-64"
          />
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Interactive Monthly Calendar (8 cols) */}
          <div className="xl:col-span-8 bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs space-y-4">
            {/* Calendar Month Navigation & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#f1f3f7]">
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrevMonth}
                  className="p-2 rounded-xl bg-[#f4f7fb] hover:bg-[#e2e8f0] text-[#18181c] transition-colors cursor-pointer"
                  title="الشهر السابق"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <h3 className="text-base font-black text-[#18181c] min-w-[140px] text-center">
                  {ARABIC_MONTHS[viewMonth]} {viewYear}
                </h3>
                <button
                  onClick={handleNextMonth}
                  className="p-2 rounded-xl bg-[#f4f7fb] hover:bg-[#e2e8f0] text-[#18181c] transition-colors cursor-pointer"
                  title="الشهر التالي"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  onClick={handleJumpToToday}
                  className="mr-2 px-3 py-1.5 rounded-xl bg-[#f5f0ff] text-[#7c3aed] hover:bg-[#ede9fe] text-xs font-bold transition-colors cursor-pointer"
                >
                  اليوم
                </button>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#627084]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#7c3aed]" />
                  <span>دورة تدريبية</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  <span>ورشة عمل</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>يوم متاح / خالٍ</span>
                </span>
              </div>
            </div>

            {/* Calendar Grid */}
            <div className="overflow-x-auto">
              <div className="min-w-[600px]">
                {/* Weekday Headers */}
                <div className="grid grid-cols-7 gap-2 mb-2">
                  {ARABIC_WEEKDAYS.map((dayName) => (
                    <div
                      key={dayName}
                      className="text-center text-[11px] font-extrabold text-[#8a94a6] py-1.5"
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                {/* Days Cells */}
                <div className="grid grid-cols-7 gap-2">
                  {calendarDays.map((cell, idx) => {
                    if (!cell.day || !cell.dateStr) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="min-h-[96px] rounded-2xl bg-[#f8fafd]/50 border border-transparent"
                        />
                      );
                    }

                    const dateStr = cell.dateStr;
                    const dayEvs = filteredEvents.filter((ev) =>
                      isDateInRange(dateStr, ev.start_date, ev.end_date)
                    );
                    const hasEvents = dayEvs.some((e) => e.status !== 'cancelled');
                    const isSelected = selectedDate === dateStr;
                    const isToday = todayStr === dateStr;

                    return (
                      <div
                        key={dateStr}
                        onClick={() => setSelectedDate(dateStr)}
                        className={`min-h-[96px] p-2 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-[#f5f0ff]/70 border-[#7c3aed] ring-2 ring-[#7c3aed]/20 shadow-xs'
                            : hasEvents
                            ? 'bg-white border-[#e2e8f0] hover:border-[#7c3aed]/50'
                            : 'bg-[#f8fafd]/80 border-[#f1f3f7] hover:border-emerald-300 hover:bg-emerald-50/30'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold ${
                              isToday
                                ? 'bg-[#18181c] text-white'
                                : isSelected
                                ? 'bg-[#7c3aed] text-white'
                                : 'text-[#18181c]'
                            }`}
                          >
                            {cell.day}
                          </span>

                          {!hasEvents ? (
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200">
                              متاح
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold text-[#7c3aed] bg-[#f5f0ff] px-1.5 py-0.5 rounded-full">
                              {dayEvs.length}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 mt-1.5">
                          {dayEvs.slice(0, 2).map((ev) => (
                            <div
                              key={ev.id}
                              className={`px-1.5 py-1 rounded-lg text-[10px] font-bold truncate flex items-center gap-1 ${
                                ev.status === 'cancelled'
                                  ? 'bg-rose-50 text-rose-500 line-through'
                                  : ev.event_type === 'course'
                                  ? 'bg-[#f5f0ff] text-[#6d28d9] border border-[#e9d5ff]'
                                  : 'bg-sky-50 text-sky-700 border border-sky-200'
                              }`}
                              title={`${ev.title} (${formatTimeArabic(ev.start_time)})`}
                            >
                              {ev.delivery_mode === 'online' ? (
                                <Video className="w-2.5 h-2.5 shrink-0" />
                              ) : (
                                <MapPin className="w-2.5 h-2.5 shrink-0" />
                              )}
                              <span className="truncate">{ev.title}</span>
                            </div>
                          ))}
                          {dayEvs.length > 2 && (
                            <div className="text-[9px] font-bold text-[#8a94a6] text-center">
                              + {dayEvs.length - 2} أخرى
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Selected Day Inspector: Busy Events & Free Time Slots (4 cols) */}
          <div className="xl:col-span-4 space-y-4">
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#f1f3f7]">
                <div>
                  <span className="text-[11px] font-bold text-[#7c3aed] block">تفاصيل اليوم المحدد</span>
                  <h3 className="text-base font-black text-[#18181c] mt-0.5">
                    {formatSelectedDateArabic(selectedDate)}
                  </h3>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleOpenCreate('course', selectedDate)}
                  icon={<PlusCircle className="w-3.5 h-3.5" />}
                >
                  حجز موعد
                </Button>
              </div>

              {/* Free Slots Section */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>الأوقات الخالية المتاحة (9 ص – 10 م)</span>
                </h4>

                {selectedDayFreeSlots.length === 0 ? (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-semibold">
                    اليوم مشغول بالكامل بالبرامج المجدولة.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {selectedDayFreeSlots.map((slot, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-2.5 rounded-2xl bg-emerald-50/60 border border-emerald-200"
                      >
                        <div className="text-xs font-bold text-emerald-900">
                          {slot.isFullDay ? (
                            <span>اليوم خالٍ بالكامل (متاح)</span>
                          ) : (
                            <span>
                              متاح من {formatTimeArabic(slot.start)} إلى{' '}
                              {formatTimeArabic(slot.end)}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() =>
                            handleOpenCreate(
                              'workshop',
                              selectedDate,
                              slot.isFullDay ? '16:00' : slot.start,
                              slot.isFullDay ? '18:00' : undefined
                            )
                          }
                          className="text-[11px] font-extrabold text-emerald-700 bg-white px-2.5 py-1 rounded-xl border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                        >
                          + إضافة هنا
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Booked Courses & Workshops on this day */}
              <div className="space-y-2.5 pt-2 border-t border-[#f1f3f7]">
                <h4 className="text-xs font-extrabold text-[#18181c] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#7c3aed]" />
                  <span>الدورات والورش في هذا اليوم ({selectedDayEvents.length})</span>
                </h4>

                {selectedDayEvents.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#f8fafd] border border-[#f1f3f7] text-center space-y-2">
                    <p className="text-xs text-[#8a94a6] font-medium">
                      لا توجد دورات أو ورش مجدولة في هذا التاريخ.
                    </p>
                    <button
                      onClick={() => handleOpenCreate('course', selectedDate)}
                      className="text-xs font-bold text-[#7c3aed] hover:underline cursor-pointer"
                    >
                      + أضف دورة أو ورشة لهذا اليوم
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedDayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-4 rounded-2xl bg-[#f8fafd] border border-[#e2e8f0] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={ev.event_type === 'course' ? 'purple' : 'blue'}
                              size="sm"
                            >
                              {ev.event_type === 'course' ? 'دورة تدريبية' : 'ورشة عمل'}
                            </Badge>
                            <Badge
                              variant={ev.delivery_mode === 'online' ? 'slate' : 'amber'}
                              size="sm"
                              className="gap-1"
                            >
                              {ev.delivery_mode === 'online' ? (
                                <>
                                  <Video className="w-3 h-3" />
                                  <span>أونلاين</span>
                                </>
                              ) : (
                                <>
                                  <MapPin className="w-3 h-3" />
                                  <span>حضوري</span>
                                </>
                              )}
                            </Badge>
                            {renderStatusBadge(ev.status)}
                          </div>

                          <span
                            className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                              ev.price === 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-[#f5f0ff] text-[#7c3aed]'
                            }`}
                          >
                            {formatMoney(ev.price)}
                          </span>
                        </div>

                        <h5 className="font-extrabold text-sm text-[#18181c]">{ev.title}</h5>
                        {ev.description && (
                          <p className="text-[11px] text-[#627084] leading-relaxed">
                            {ev.description}
                          </p>
                        )}

                        <div className="space-y-1 text-[11px] text-[#627084] pt-1">
                          <div className="flex items-center gap-1.5 font-semibold text-[#18181c]">
                            <Clock className="w-3.5 h-3.5 text-[#7c3aed]" />
                            <span>
                              الوقت: {formatTimeArabic(ev.start_time)} –{' '}
                              {formatTimeArabic(ev.end_time)}
                            </span>
                          </div>
                          {ev.end_date > ev.start_date && (
                            <div className="flex items-center gap-1.5">
                              <CalendarIcon className="w-3.5 h-3.5 text-[#8a94a6]" />
                              <span>
                                المدة: من {ev.start_date} إلى {ev.end_date}
                              </span>
                            </div>
                          )}
                          {ev.location_or_link && (
                            <div className="flex items-center gap-1.5">
                              {ev.delivery_mode === 'online' ? (
                                <Video className="w-3.5 h-3.5 text-[#8a94a6]" />
                              ) : (
                                <MapPin className="w-3.5 h-3.5 text-[#8a94a6]" />
                              )}
                              <span>{ev.location_or_link}</span>
                            </div>
                          )}
                          {(ev.instructor_name || ev.instructor?.full_name) && (
                            <div className="flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[#8a94a6]" />
                              <span>
                                المقدم: {ev.instructor_name || ev.instructor?.full_name}
                                {ev.capacity ? ` • السعة: ${ev.capacity} مقعد` : ''}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[#e2e8f0]/60">
                          <button
                            onClick={() => handleOpenEdit(ev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#e2e8f0] text-[11px] font-bold text-[#627084] hover:text-[#7c3aed] transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>تعديل</span>
                          </button>
                          {isManager && (
                            <button
                              onClick={() => {
                                setDeleteTargetId(ev.id);
                                setDeleteModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-rose-200 text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Timeline / Schedule Plan View */
        <div className="bg-white rounded-3xl border border-[#f1f3f7] p-5 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-[#f1f3f7] text-[#8a94a6] font-bold text-xs">
                  <th className="py-3 px-4">الدورة / الورشة</th>
                  <th className="py-3 px-4">النوع والانعقاد</th>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">الوقت</th>
                  <th className="py-3 px-4">السعر</th>
                  <th className="py-3 px-4">المقدم والمكان</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f3f7]">
                {filteredEvents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-xs text-[#8a94a6]">
                      لا توجد دورات أو ورش مطابقة للبحث
                    </td>
                  </tr>
                ) : (
                  filteredEvents.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#f8fafd] transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-extrabold text-xs text-[#18181c]">{ev.title}</p>
                        {ev.description && (
                          <p className="text-[11px] text-[#8a94a6] mt-0.5 line-clamp-1">
                            {ev.description}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            variant={ev.event_type === 'course' ? 'purple' : 'blue'}
                            size="sm"
                          >
                            {ev.event_type === 'course' ? 'دورة' : 'ورشة'}
                          </Badge>
                          <Badge
                            variant={ev.delivery_mode === 'online' ? 'slate' : 'amber'}
                            size="sm"
                          >
                            {ev.delivery_mode === 'online' ? 'أونلاين' : 'حضوري'}
                          </Badge>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs font-semibold text-[#18181c]">
                        {ev.end_date > ev.start_date
                          ? `${ev.start_date} ← ${ev.end_date}`
                          : ev.start_date}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#627084]">
                        {formatTimeArabic(ev.start_time)} – {formatTimeArabic(ev.end_time)}
                      </td>

                      <td className="py-3.5 px-4 font-extrabold text-xs text-[#7c3aed]">
                        {formatMoney(ev.price)}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#627084]">
                        <p className="font-bold text-[#18181c]">
                          {ev.instructor_name || ev.instructor?.full_name || 'فريق الجوزاء'}
                        </p>
                        {ev.location_or_link && (
                          <p className="text-[11px] text-[#8a94a6] truncate max-w-[180px]">
                            {ev.location_or_link}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">{renderStatusBadge(ev.status)}</td>

                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenEdit(ev)}
                            className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#8a94a6] hover:text-[#7c3aed] transition-colors cursor-pointer"
                            title="تعديل"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {isManager && (
                            <button
                              onClick={() => {
                                setDeleteTargetId(ev.id);
                                setDeleteModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-[#8a94a6] hover:text-rose-600 transition-colors cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Training Event */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingId
            ? 'تعديل بيانات الدورة / الورشة'
            : eventType === 'course'
            ? 'إضافة دورة تدريبية جديدة'
            : 'إضافة ورشة عمل جديدة'
        }
        description="تُحفظ البيانات تلقائياً في قاعدة البيانات وتظهر مباشرة في الكالندر لجميع الأعضاء"
        maxWidth="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type & Delivery Mode Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">النوع</label>
              <div className="grid grid-cols-2 gap-2 bg-[#f4f7fb] p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setEventType('course')}
                  className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    eventType === 'course'
                      ? 'bg-[#7c3aed] text-white shadow-xs'
                      : 'text-[#627084]'
                  }`}
                >
                  دورة تدريبية
                </button>
                <button
                  type="button"
                  onClick={() => setEventType('workshop')}
                  className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    eventType === 'workshop'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-[#627084]'
                  }`}
                >
                  ورشة عمل
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                نمط الحضور (أونلاين / حضوري)
              </label>
              <div className="grid grid-cols-2 gap-2 bg-[#f4f7fb] p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('online')}
                  className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    deliveryMode === 'online'
                      ? 'bg-white text-[#7c3aed] shadow-xs'
                      : 'text-[#627084]'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>أونلاين</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode('in_person')}
                  className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    deliveryMode === 'in_person'
                      ? 'bg-white text-amber-700 shadow-xs'
                      : 'text-[#627084]'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>حضوري</span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18181c] mb-1.5">
              عنوان الدورة أو الورشة <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: دورة أساسيات التسويق الرقمي بالذكاء الاصطناعي"
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
            />
          </div>

          {/* Dates & Times */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                تاريخ البداية <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate < e.target.value) setEndDate(e.target.value);
                }}
                className="w-full px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                تاريخ النهاية
              </label>
              <input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                وقت البداية <span className="text-rose-500">*</span>
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                وقت النهاية <span className="text-rose-500">*</span>
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>
          </div>

          {/* Conflict Alert */}
          {conflictingEvents.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-extrabold">
                  تنبيه تعارض وقتي مع فعالية أخرى!
                </strong>
                <span>
                  يوجد تعارض في هذا التاريخ والوقت مع:{' '}
                  {conflictingEvents
                    .map(
                      (c) =>
                        `«${c.title}» (${formatTimeArabic(c.start_time)} – ${formatTimeArabic(
                          c.end_time
                        )})`
                    )
                    .join('، ')}
                </span>
              </div>
            </div>
          )}

          {/* Price, Capacity, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                السعر (ر.س — ضع 0 للمجاني) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="مثال: 450"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                السعة الاستيعابية (اختياري)
              </label>
              <input
                type="number"
                min="1"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="مثال: 30 متدرب"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">الحالة</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TrainingEventStatus)}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              >
                <option value="scheduled">مجدولة (قادمة)</option>
                <option value="ongoing">جارية الآن</option>
                <option value="completed">مكتملة</option>
                <option value="cancelled">ملغاة</option>
              </select>
            </div>
          </div>

          {/* Location/Link & Instructor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                {deliveryMode === 'online'
                  ? 'المنصة أو رابط البث (أونلاين)'
                  : 'المكان / عنوان القاعة (حضوري)'}
              </label>
              <input
                type="text"
                value={locationOrLink}
                onChange={(e) => setLocationOrLink(e.target.value)}
                placeholder={
                  deliveryMode === 'online'
                    ? 'مثال: Zoom / Google Meet'
                    : 'مثال: مقر الجوزاء — القاعة الرئيسية'
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                المدرب / المسؤول
              </label>
              <div className="flex gap-2">
                <select
                  value={instructorId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setInstructorId(pid);
                    const found = profiles.find((p) => p.id === pid);
                    if (found) setInstructorName(found.full_name);
                  }}
                  className="w-1/2 px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                >
                  <option value="">مدرب خارجي</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={instructorName}
                  onChange={(e) => setInstructorName(e.target.value)}
                  placeholder="اسم المدرب"
                  className="w-1/2 px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18181c] mb-1.5">
              وصف مختصر ومحاور الدورة / الورشة
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="نبذة سريعة عن الفئة المستهدفة ومحاور اللقاء..."
              className="w-full px-4 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#f1f3f7]">
            <Button type="button" variant="outline" size="md" onClick={() => setModalOpen(false)}>
              إلغاء
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={submitting}
              icon={<CalendarIcon className="w-4 h-4" />}
            >
              {editingId ? 'حفظ التعديلات' : 'إضافة للكالندر وقاعدة البيانات'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Delete Confirmation */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="تأكيد الحذف"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-rose-50 text-rose-800 border border-rose-200">
            <AlertTriangle className="w-6 h-6 shrink-0 text-rose-600" />
            <p className="text-xs leading-relaxed">
              هل أنت متأكد من حذف هذه الدورة أو الورشة من الكالندر نهائياً؟
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button variant="outline" size="md" onClick={() => setDeleteModalOpen(false)}>
              تراجع
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={submitting}
              onClick={handleConfirmDelete}
              icon={<Trash2 className="w-4 h-4" />}
            >
              حذف نهائي
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
