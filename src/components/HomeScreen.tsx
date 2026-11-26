import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Polygon, Circle, Tooltip, useMap, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { useLocation } from '../hooks/useLocation';
import { useFirebase } from './FirebaseProvider';
import { useGlobalData } from '../hooks/useGlobalData';
import { LogOut, Navigation, AlertTriangle, Loader2, Moon, Sun, X, CheckCircle2, Flame, LocateFixed, TrendingUp, BarChart2, Target, Award, Zap, Heart, MapPin, Clock, Activity, Calendar, Grid, ArrowUpRight, Users, Trophy, Settings } from 'lucide-react';
import { logout } from '../services/authService';
import { saveRunSession } from '../services/runService';
import { getTacticalAdvice } from '../services/aiTactician';
import { Leaderboard } from './Leaderboard';
import { WelcomeScreen } from './WelcomeScreen';
import { OnboardingScreen } from './OnboardingScreen';
import * as turf from '@turf/turf';
import { calculateDecayedStrength, getStrengthLevel, escapeHtml, TerritorySpatialHash } from '../lib/utils';
import { MAP_TILE_ATTRIBUTION, MAP_TILE_URL } from '../lib/mapTiles';
import { calculateNextStreak } from '../lib/streak';
import { requestNotificationPermission, listenToNotifications, markNotificationAsRead, AppNotification } from '../services/notificationService';

import { NavigationTabBar } from './ui/NavigationTabBar';
import { BottomHUD } from './ui/BottomHUD';
import { RivalAlertBanner } from './ui/RivalAlertBanner';
import { TerritoryPolygon } from './ui/TerritoryPolygon';
import { ProfileCard } from './ui/ProfileCard';
import { ProfileSettings } from './ProfileSettings';
import { GeneralSettings } from './GeneralSettings';
import { DataPermissionsSettings } from './DataPermissionsSettings';
import { SupportSettings } from './SupportSettings';
import { RunHistory } from './RunHistory';
import { SocialScreen } from './SocialScreen';
import { useWakeLock } from '../hooks/useWakeLock';
import { PWAInstallButton } from './PWAInstallButton';
import { Capacitor } from '@capacitor/core';
import { LocationDisclosure, LOCATION_CONSENT_KEY } from './LocationDisclosure';
import { A11yAudit } from './A11yAudit';
import { trackEvent, AnalyticsEvents } from '../lib/analytics';
import { useFriendLiveLocations } from '../hooks/useFriendLive';
import { clearLiveLocation, publishLiveLocation } from '../services/liveLocationService';
import { capacitorGPS } from '../services/capacitorGPS';
import { locationGranted } from '../lib/locationAccess';

import { AchievementBadge } from './ui/AchievementBadge';
import { User, Session } from '../types';
import { GlassCard } from './ui/GlassCard';
import { NeonText } from './ui/NeonText';
import { cn } from '../lib/utils';
import { collection, query, where, getDocs, orderBy, Timestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

// Helper to convert Firestore timestamp to Date
function toDate(val: Date | { toDate: () => Date } | number | string | null | undefined): Date {
  if (!val) return new Date(0);
  if (val instanceof Date) return val;
  if (typeof val === 'object' && 'toDate' in val) return val.toDate();
  if (typeof val === 'number') return new Date(val);
  return new Date(val);
}

import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  RadialBarChart,
  RadialBar,
} from 'recharts';
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, eachWeekOfInterval, eachMonthOfInterval } from 'date-fns';

// Fix for default Leaflet icon missing in Vite/Webpack
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Keeps the camera on the runner until they drag the map
function FollowUser({ lat, lng, enabled, recenterTick }: { lat: number; lng: number; enabled: boolean; recenterTick: number }) {
  const map = useMap();
  const sawFix = useRef(false);
  const prev = useRef<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const last = prev.current;
    const jumped = !!last && (Math.abs(last.lat - lat) > 0.02 || Math.abs(last.lng - lng) > 0.02);
    prev.current = { lat, lng };
    if (!sawFix.current || jumped) {
      map.setView([lat, lng], 17, { animate: sawFix.current && !jumped });
      sawFix.current = true;
      return;
    }
    map.panTo([lat, lng], { animate: true, duration: 0.5 });
  }, [lat, lng, enabled, map, recenterTick]);
  return null;
}

function StopFollowOnDrag({ onDrag }: { onDrag: () => void }) {
  const map = useMap();
  useEffect(() => {
    map.on('dragstart', onDrag);
    return () => { map.off('dragstart', onDrag); };
  }, [map, onDrag]);
  return null;
}

function FitMapToFrame() {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    const id = window.setTimeout(fix, 0);
    window.addEventListener('resize', fix);
    return () => { window.clearTimeout(id); window.removeEventListener('resize', fix); };
  }, [map]);
  return null;
}

function getTerritoryBadgeSVG(user: User | undefined): string {
  if (!user) return '';
  const achs = user.achievements || [];
  const svgs = {
    century_club: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-yellow-400 drop-shadow-[0_0_3px_rgba(250,204,21,0.8)]"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>`,
    marathoner: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-blue-400 drop-shadow-[0_0_3px_rgba(96,165,250,0.8)]"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"></path><path d="M11 12 5.12 2.2"></path><path d="m13 12 5.88-9.8"></path><path d="M8 7h8"></path><circle cx="12" cy="17" r="5"></circle><path d="M12 18v-2h-.5"></path></svg>`,
    empire_builder: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-emerald-400 drop-shadow-[0_0_3px_rgba(52,211,153,0.8)]"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" x2="4" y1="22" y2="15"></line></svg>`,
    first_run: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-orange-400 drop-shadow-[0_0_3px_rgba(251,146,60,0.8)]"><path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"></path><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"></path><path d="M16 17h4"></path><path d="M4 13h4"></path></svg>`,
    default: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-slate-300 drop-shadow-[0_0_3px_rgba(203,213,225,0.8)]"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`
  };
  if (achs.includes('century_club')) return svgs.century_club;
  if (achs.includes('marathoner')) return svgs.marathoner;
  if (achs.includes('empire_builder')) return svgs.empire_builder;
  if (achs.includes('first_run')) return svgs.first_run;
  const level = Math.floor((user.totalDistance || 0) / 10) + 1;
  if (level >= 10) return svgs.century_club;
  if (level >= 5) return svgs.marathoner;
  return svgs.default;
}

const COLORS = {
  cyan: '#00E5FF',
  violet: '#7B2FFF',
  amber: '#FFB800',
  emerald: '#00FF88',
  coral: '#FF6B6B',
  pink: '#FF3CAC',
};

interface StatCardProps {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value: string | number;
  trend?: { value: number; label: string };
  color?: string;
  unit?: string;
}

function StatCard({ icon: Icon, label, value, trend, color = COLORS.cyan, unit = '' }: StatCardProps) {
  return (
    <GlassCard variant="base" className="p-5 rounded-2xl flex flex-col gap-2 border border-white/10 hover:border-white/20 transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-white/5 border border-white/10">
            <Icon size={20} className="text-white" />
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">{label}</span>
        </div>
        {trend && (
          <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
            <TrendingUp size={12} className="text-emerald-400" />
            <span className="text-[10px] font-bold text-emerald-400">{trend.value > 0 ? '+' : ''}{trend.value}%</span>
            <span className="text-[10px] text-white/40">{trend.label}</span>
          </div>
        )}
      </div>
      <div className="flex items-baseline gap-1 mt-2">
        <span className="text-3xl font-display font-bold text-white" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{value}</span>
        {unit && <span className="text-sm text-white/40 font-mono">{unit}</span>}
      </div>
    </GlassCard>
  );
}

function MiniLineChart({ data, color = COLORS.cyan, height = 80 }: { data: number[]; color?: string; height?: number }) {
  if (!data.length) return <div className={`h-${height} w-full`} />;
  
  const chartData = data.map((value, index) => ({ value, index }));
  
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`gradient-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fillOpacity={1}
          fill={`url(#gradient-${color.replace('#', '')})`}
        />
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
        <XAxis axisLine={false} tickLine={false} tick={false} />
        <YAxis axisLine={false} tickLine={false} tick={false} />
        <RechartsTooltip content={({ active, payload }) => {
          if (!active || !payload.length) return null;
          return (
            <GlassCard variant="base" className="p-2 rounded-lg">
              <span className="text-xs font-mono text-white" style={{ color }}>{payload[0].value}</span>
            </GlassCard>
          );
        }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function WeeklyDistanceChart({ sessions }: { sessions: Session[] }) {
  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: weekStart, end: weekEnd });
  
  const dayData = days.map(day => {
    const daySessions = sessions.filter(s => {
      const sessionDate = toDate(s.startTime);
      return format(sessionDate, 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd');
    });
    const totalKm = daySessions.reduce((sum, s) => sum + (s.distanceCovered || 0) / 1000, 0);
    return { day: format(day, 'EEE'), date: format(day, 'MMM d'), value: Math.round(totalKm * 100) / 100 };
  });

  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Weekly Distance</h3>
        <span className="text-[10px] text-white/40">{format(weekStart, 'MMM d')} - {format(weekEnd, 'MMM d')}</span>
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={dayData} layout="vertical" margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" horizontal={false} />
          <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.4)' }} />
          <YAxis type="category" dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.6)' }} width={40} />
          <RechartsTooltip content={({ active, payload }) => {
            if (!active || !payload.length) return null;
            const item = dayData.find(d => d.day === payload[0].value);
            return (
              <GlassCard variant="base" className="p-2 rounded-lg">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-white/60">{item?.date}</span>
                  <span className="text-lg font-bold font-mono text-white" style={{ color: COLORS.cyan }}>{item?.value} km</span>
                </div>
              </GlassCard>
            );
          }} />
          <Bar dataKey="value" radius={[0, 8, 8, 0]}>
            {dayData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.value > 0 ? `url(#weeklyGradient)` : 'rgba(255,255,255,0.05)'} />
            ))}
          </Bar>
          <defs>
            <linearGradient id="weeklyGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={COLORS.cyan} stopOpacity={0.8} />
              <stop offset="100%" stopColor={COLORS.violet} stopOpacity={0.8} />
            </linearGradient>
          </defs>
        </BarChart>
      </ResponsiveContainer>
    </GlassCard>
  );
}

function MonthlyProgressChart({ sessions }: { sessions: Session[] }) {
  const now = new Date();
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const weeks = eachWeekOfInterval({ start: monthStart, end: monthEnd }, { weekStartsOn: 1 });
  
  const weekData = weeks.map((weekStart, i) => {
    const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
    const weekSessions = sessions.filter(s => {
      const sessionDate = toDate(s.startTime);
      return sessionDate >= weekStart && sessionDate <= weekEnd;
    });
    const totalKm = weekSessions.reduce((sum, s) => sum + (s.distanceCovered || 0) / 1000, 0);
    const totalRuns = weekSessions.length;
    return { week: `W${i + 1}`, value: Math.round(totalKm * 100) / 100, runs: totalRuns };
  });

  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Monthly Progress</h3>
        <span className="text-[10px] text-white/40">{format(monthStart, 'MMM yyyy')}</span>
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={weekData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
          <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.6)' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.4)' }} />
          <RechartsTooltip content={({ active, payload }) => {
            if (!active || !payload.length) return null;
            const item = weekData.find(d => d.week === payload[0].value);
            return (
              <GlassCard variant="base" className="p-2 rounded-lg">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-white/60">{item?.week}</span>
                  <span className="text-lg font-bold font-mono text-white" style={{ color: COLORS.amber }}>{item?.value} km</span>
                  <span className="text-xs text-white/40">{item?.runs} runs</span>
                </div>
              </GlassCard>
            );
          }} />
          <Line
            type="monotone"
            dataKey="value"
            stroke={COLORS.amber}
            strokeWidth={3}
            dot={false}
            activeDot={{ r: 6, strokeWidth: 2, stroke: '#080B12' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </GlassCard>
  );
}

function PaceDistributionChart({ sessions }: { sessions: Session[] }) {
  const paceData = sessions
    .filter(s => s.distanceCovered > 500 && s.startTime && s.endTime)
    .map(s => {
      const start = toDate(s.startTime);
      const end = toDate(s.endTime);
      const durationMin = (end.getTime() - start.getTime()) / 60000;
      const distanceKm = s.distanceCovered / 1000;
      if (durationMin === 0 || distanceKm === 0) return null;
      const pace = durationMin / distanceKm;
      const paceMin = Math.floor(pace);
      const paceSec = Math.round((pace - paceMin) * 60);
      return { pace: `${paceMin}:${paceSec.toString().padStart(2, '0')}`, value: pace };
    })
    .filter(Boolean);

  const buckets: Record<string, number> = {};
  paceData.forEach(p => {
    if (!p) return;
    const key = p.pace.split(':')[0];
    buckets[key] = (buckets[key] || 0) + 1;
  });

  const chartData = Object.entries(buckets)
    .map(([pace, count]) => ({ pace: `${pace}:00`, count }))
    .sort((a, b) => parseInt(a.pace) - parseInt(b.pace))
    .slice(0, 10);

  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Pace Distribution</h3>
        <span className="text-[10px] text-white/40">{sessions.length} runs</span>
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" horizontal={false} />
          <XAxis dataKey="pace" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.4)' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.4)' }} />
          <RechartsTooltip content={({ active, payload }) => {
            if (!active || !payload.length) return null;
            return (
              <GlassCard variant="base" className="p-2 rounded-lg">
                <span className="text-lg font-bold font-mono text-white" style={{ color: COLORS.coral }}>{payload[0].value} runs</span>
              </GlassCard>
            );
          }} />
          <Bar dataKey="count" radius={[8, 8, 0, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={`pace-${index}`} fill={index % 2 === 0 ? `url(#paceGradient1)` : `url(#paceGradient2)`} />
            ))}
          </Bar>
          <defs>
            <linearGradient id="paceGradient1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLORS.coral} stopOpacity={0.9} />
              <stop offset="100%" stopColor={COLORS.pink} stopOpacity={0.7} />
            </linearGradient>
            <linearGradient id="paceGradient2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLORS.violet} stopOpacity={0.9} />
              <stop offset="100%" stopColor={COLORS.cyan} stopOpacity={0.7} />
            </linearGradient>
          </defs>
        </BarChart>
      </ResponsiveContainer>
    </GlassCard>
  );
}

function TerritoryBreakdown({ territories, authUser }: { territories: any[]; authUser: any }) {
  const userTerritories = territories.filter(t => t.uid === authUser?.uid);
  const totalArea = userTerritories.reduce((sum, t) => sum + (t.areaKm2 || 0), 0);
  const avgStrength = userTerritories.length 
    ? Math.round(userTerritories.reduce((sum, t) => sum + calculateDecayedStrength(t.strength || 0, t.lastUpdated), 0) / userTerritories.length)
    : 0;
  const contested = territories.filter(t => t.uid !== authUser?.uid).length;

  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10">
      <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Territory Overview</h3>
      <div className="grid grid-cols-3 gap-4">
        <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
          <div className="text-3xl font-bold font-mono text-white" style={{ color: COLORS.emerald, fontFamily: "'JetBrains Mono', monospace" }}>{totalArea.toFixed(2)}</div>
          <div className="text-[10px] text-white/50 uppercase tracking-wider mt-1">km² Total</div>
        </div>
        <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
          <div className="text-3xl font-bold font-mono text-white" style={{ color: COLORS.cyan, fontFamily: "'JetBrains Mono', monospace" }}>{avgStrength}</div>
          <div className="text-[10px] text-white/50 uppercase tracking-wider mt-1">Avg Power</div>
        </div>
        <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
          <div className="text-3xl font-bold font-mono text-white" style={{ color: COLORS.amber, fontFamily: "'JetBrains Mono', monospace" }}>{userTerritories.length}</div>
          <div className="text-[10px] text-white/50 uppercase tracking-wider mt-1">Sectors</div>
        </div>
      </div>
      <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between">
        <span className="text-sm text-white/60">Contested nearby</span>
        <span className="text-lg font-bold font-mono text-white" style={{ color: COLORS.coral }}>{contested}</span>
      </div>
    </GlassCard>
  );
}

function StreakRing({ currentStreak, longestStreak }: { currentStreak: number; longestStreak: number }) {
  const progress = longestStreak > 0 ? Math.min(currentStreak / longestStreak, 1) : 0;
  
  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10 relative">
      <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Active Streak</h3>
      <div className="flex items-center justify-center">
        <ResponsiveContainer width={140} height={140}>
          <RadialBarChart data={[{ value: progress * 100 }]}>
            <RadialBar
              cx="50%"
              cy="50%"
              radius={85}
              dataKey="value"
              minAngle={-90}
              background={{ fill: 'rgba(255,255,255,0.05)' }}
            >
              <Cell fill={`url(#streakGradient)`} />
            </RadialBar>
            <defs>
              <linearGradient id="streakGradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={COLORS.amber} stopOpacity={0.9} />
                <stop offset="100%" stopColor={COLORS.coral} stopOpacity={0.9} />
              </linearGradient>
            </defs>
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-4xl font-bold font-mono text-white" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{currentStreak}</div>
          <div className="text-[10px] text-white/50 uppercase tracking-wider">Days</div>
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-6 text-center">
        <div>
          <div className="text-xl font-bold font-mono text-white" style={{ color: COLORS.emerald, fontFamily: "'JetBrains Mono', monospace" }}>{longestStreak}</div>
          <div className="text-[10px] text-white/50 uppercase tracking-wider">Best</div>
        </div>
        <div>
          <div className="text-xl font-bold font-mono text-white" style={{ color: COLORS.cyan, fontFamily: "'JetBrains Mono', monospace" }}>{Math.round(progress * 100)}%</div>
          <div className="text-[10px] text-white/50 uppercase tracking-wider">To Record</div>
        </div>
      </div>
    </GlassCard>
  );
}

function RecentRunsList({ sessions }: { sessions: Session[] }) {
  const recent = sessions.slice(0, 5);
  
  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Recent Runs</h3>
        <span className="text-[10px] text-white/40">{sessions.length} total</span>
      </div>
      <div className="space-y-3">
        {recent.map((run, i) => {
          const date = toDate(run.startTime);
          const end = toDate(run.endTime);
          const durationMin = Math.round((end.getTime() - date.getTime()) / 60000);
          const distanceKm = (run.distanceCovered || 0) / 1000;
          const pace = distanceKm > 0 ? durationMin / distanceKm : 0;
          const paceMin = Math.floor(pace);
          const paceSec = Math.round((pace - paceMin) * 60);
          
          return (
            <div key={run.id || i} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10 hover:border-white/20 transition-colors group">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-violet-500 flex items-center justify-center text-white font-bold text-sm">
                  {format(date, 'd')}
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{format(date, 'EEE, MMM d')}</div>
                  <div className="text-[10px] text-white/40 flex items-center gap-2">
                    <span>{distanceKm.toFixed(2)} km</span>
                    <span>·</span>
                    <span>{durationMin} min</span>
                    <span>·</span>
                    <span>{paceMin}:{paceSec.toString().padStart(2, '0')}/km</span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold font-mono text-white" style={{ color: COLORS.emerald, fontFamily: "'JetBrains Mono', monospace" }}>
                  {run.territoryGained ? `+${Math.round(run.territoryGained)}m²` : '—'}
                </div>
                <div className="text-[10px] text-white/40">Territory</div>
              </div>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}

function AchievementProgress({ user }: { user: User | null }) {
  const achievements = [
    { id: 'first_run', name: 'First Steps', desc: 'Complete your first run', icon: '🏃', progress: (user?.totalRuns || 0) > 0 ? 100 : 0, target: 1 },
    { id: 'marathoner', name: 'Marathoner', desc: 'Run 42.2 km total', icon: '🏅', progress: Math.min((user?.totalDistance || 0) / 42.2, 1) * 100, target: 42.2 },
    { id: 'century_club', name: 'Century Club', desc: 'Run 100 km total', icon: '💯', progress: Math.min((user?.totalDistance || 0) / 100, 1) * 100, target: 100 },
    { id: 'empire_builder', name: 'Empire Builder', desc: 'Claim 10 km² territory', icon: '🏰', progress: 0, target: 10 },
    { id: 'streak_7', name: 'Week Warrior', desc: '7 day run streak', icon: '🔥', progress: Math.min((user?.currentStreak || 0) / 7, 1) * 100, target: 7 },
    { id: 'streak_30', name: 'Month Master', desc: '30 day run streak', icon: '📅', progress: Math.min((user?.currentStreak || 0) / 30, 1) * 100, target: 30 },
  ];

  return (
    <GlassCard variant="elevated" className="p-5 rounded-2xl border border-white/10">
      <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Achievements</h3>
      <div className="space-y-4">
        {achievements.map(ach => (
          <div key={ach.id} className="flex items-center gap-4 group">
            <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-2xl shrink-0">
              {ach.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-white truncate">{ach.name}</span>
                <span className="text-[10px] font-mono text-white/50">{Math.round(ach.progress)}%</span>
              </div>
              <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div 
                  className="h-full rounded-full transition-all duration-500"
                  style={{ 
                    width: `${ach.progress}%`,
                    background: ach.progress >= 100 
                      ? `linear-gradient(90deg, ${COLORS.amber}, ${COLORS.coral})`
                      : `linear-gradient(90deg, ${COLORS.cyan}, ${COLORS.violet})`
                  }}
                />
              </div>
              <div className="text-[10px] text-white/40 mt-1">{ach.desc}</div>
            </div>
            {ach.progress >= 100 && (
              <CheckCircle2 size={20} className="text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            )}
          </div>
        ))}
      </div>
    </GlassCard>
  );
}

// --- Main HomeScreen ---

export function HomeScreen() {
  const { userProfile, authUser } = useFirebase();
  const { currentLocation, accuracy, trail, error, isTracking, isRunning, isPaused, elapsedTime, permission, startRun, pauseRun, resumeRun, endRun, resetRun, simulateRun, requestPermission } = useLocation();
  const { territories, leaderboardUsers, loading } = useGlobalData();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  
  const userTerritoryStats = useMemo(() => {
    if (!authUser) return { totalArea: 0, avgStrength: 0 };
    const userTerritories = territories.filter(t => t.uid === authUser.uid);
    if (userTerritories.length === 0) return { totalArea: 0, avgStrength: 0 };
    let totalArea = 0;
    let totalStrength = 0;
    userTerritories.forEach(t => {
      totalArea += (t.areaKm2 || 0);
      totalStrength += calculateDecayedStrength(t.strength || 0, t.lastUpdated);
    });
    return { totalArea, avgStrength: Math.round(totalStrength / userTerritories.length) };
  }, [territories, authUser]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [activeTab, setActiveTab] = useState<'map' | 'leaderboard' | 'history' | 'profile' | 'settings' | 'social'>('map');
  const [showWelcome, setShowWelcome] = useState(false);
  const [forceTutorial, setForceTutorial] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [summaryData, setSummaryData] = useState({ distance: 0, area: 0, streak: 0 });
  const [activeNotification, setActiveNotification] = useState<AppNotification | null>(null);
  const [coachAdvice, setCoachAdvice] = useState<string | null>(null);
  const [followUser, setFollowUser] = useState(true);
  const [recenterTick, setRecenterTick] = useState(0);
  const [locationPromptDismissed, setLocationPromptDismissed] = useState(false);
  const stopFollow = useCallback(() => setFollowUser(false), []);
  const friendIds = userProfile?.friends ?? [];
  const friendLive = useFriendLiveLocations(friendIds);

  useWakeLock(isRunning && !isPaused);

  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (!authUser || !userProfile) return;
    if (!isRunning) {
      if (wasRunningRef.current) {
        wasRunningRef.current = false;
        clearLiveLocation(authUser.uid).catch(() => undefined);
      }
      return;
    }
    wasRunningRef.current = true;
    if (!currentLocation || accuracy == null || accuracy <= 0 || accuracy > 50) return;
    const handle = window.setTimeout(() => {
      publishLiveLocation({
        uid: authUser.uid,
        lat: currentLocation.lat,
        lng: currentLocation.lng,
        accuracy,
        displayName: userProfile.displayName || 'Runner',
        territoryColor: userProfile.territoryColor || '#3B82F6',
      }).catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(handle);
  }, [authUser, userProfile, isRunning, isPaused, currentLocation, accuracy]);

  const triggerHaptic = (pattern: number | number[] = 30) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate(pattern); } catch { /* ignore */ }
    }
  };

  useEffect(() => {
    if (activeTab !== 'map' || showSummary) {
      window.history.pushState({ territoryView: activeTab, showSummary }, '');
    }
  }, [activeTab, showSummary]);

  useEffect(() => {
    const handlePopState = () => {
      if (showSummary) { setShowSummary(false); setNewAchievements([]); }
      else if (activeTab !== 'map') { setActiveTab('map'); }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeTab, showSummary]);

  useEffect(() => {
    let cancelled = false;
    const distance = showSummary
      ? (userProfile?.totalDistance || 0) + summaryData.distance
      : (userProfile?.totalDistance || 0);
    const runs = showSummary
      ? (userProfile?.totalRuns || 0) + 1
      : (userProfile?.totalRuns || 0);

    const storageKey = `tactician:${distance.toFixed(1)}:${runs}`;
    let cached: string | null = null;
    try { cached = sessionStorage.getItem(storageKey); } catch { cached = null; }
    if (cached) { setCoachAdvice(cached); return; }

    getTacticalAdvice(distance, runs).then((advice) => {
      if (cancelled) return;
      if (!advice.startsWith('Tactician AI (Offline)')) {
        try { sessionStorage.setItem(storageKey, advice); } catch { /* ignore */ }
      }
      setCoachAdvice(advice);
    });
    return () => { cancelled = true; };
  }, [showSummary, summaryData.distance, userProfile?.totalDistance, userProfile?.totalRuns]);

  const handleCloseWelcome = () => {
    sessionStorage.setItem('welcomeShown', 'true');
    localStorage.setItem('territoryOnboardingCompleted', 'true');
    setShowWelcome(false);
    setForceTutorial(false);
  };

  useEffect(() => {
    if (!authUser) return;
    if (userProfile?.preferences?.notifications !== false) { requestNotificationPermission(); }
    const shouldShow = userProfile?.preferences?.notifications !== false;
    const unsubscribe = listenToNotifications(authUser.uid, shouldShow, (newNotifications) => {
      const relevant = newNotifications.find(n => n.type === 'territory_contested' || n.type === 'territory_lost');
      if (relevant) {
        setActiveNotification(relevant);
        setTimeout(() => {
          setActiveNotification(current => current?.id === relevant.id ? null : current);
          markNotificationAsRead(authUser.uid, relevant.id);
        }, 10000);
      }
      newNotifications
        .filter(n => n.type !== 'territory_contested' && n.type !== 'territory_lost')
        .forEach(notif => markNotificationAsRead(authUser.uid, notif.id));
    });
    return () => unsubscribe();
  }, [authUser, userProfile?.preferences?.notifications]);

  // Fetch sessions
  useEffect(() => {
    const fetchSessions = async () => {
      if (!authUser) return;
      try {
        const q = query(
          collection(db, 'sessions'),
          where('uid', '==', authUser.uid),
          orderBy('startTime', 'desc')
        );
        const snapshot = await getDocs(q);
        const fetchedSessions = snapshot.docs.map(doc => ({
          ...doc.data(),
          id: doc.id
        })) as unknown as Session[];
        setSessions(fetchedSessions);
      } catch (error) {
        console.error("Error fetching sessions:", error);
      } finally {
        setSessionsLoading(false);
      }
    };
    fetchSessions();
  }, [authUser]);

  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const [scrollY, setScrollY] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleDefend = () => {
    if (activeNotification && mapInstance) {
      if (activeNotification.data?.lat && activeNotification.data?.lng) {
        mapInstance.flyTo([activeNotification.data.lat, activeNotification.data.lng], 16, { animate: true, duration: 2 });
      }
      markNotificationAsRead(authUser!.uid, activeNotification.id);
      setActiveNotification(null);
    }
  };

  useEffect(() => {
    if (isDarkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', isDarkMode ? '#080B12' : '#F1F5F9');
  }, [isDarkMode]);

  const createPulsingIcon = (color: string) => L.divIcon({
    className: 'bg-transparent border-none',
    html: `
      <div class="relative flex h-8 w-8 items-center justify-center -ml-4 -mt-4">
        <span class="animate-ping absolute inline-flex h-full w-full rounded-full opacity-40 mix-blend-screen" style="background-color: ${color}; box-shadow: 0 0 20px ${color}"></span>
        <span class="relative inline-flex rounded-full h-3 w-3 border-[1.5px] border-white shadow-[0_0_15px_rgba(255,255,255,0.8)]" style="background-color: ${color}"></span>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });

  const polylinePositions = trail.map(point => [point.lat, point.lng] as [number, number]);

  const spatialHash = useMemo(() => {
    const hash = new TerritorySpatialHash(1.0);
    territories.forEach(t => hash.insert(t));
    return hash;
  }, [territories]);

  const friendIdSet = useMemo(() => new Set(friendIds), [friendIds]);

  const visibleTerritories = useMemo(() => {
    const finalVisible = new Set<any>();
    if (currentLocation && !loading) {
      const candidateTerritories = spatialHash.queryRadius(currentLocation.lat, currentLocation.lng, 5.0);
      const userPt = turf.point([currentLocation.lng, currentLocation.lat]);
      candidateTerritories.forEach(t => {
        if (!t.coordinates || t.coordinates.length === 0) return;
        const terrPt = turf.point([t.coordinates[0].lng, t.coordinates[0].lat]);
        const dist = turf.distance(userPt, terrPt, { units: 'kilometers' });
        if (dist <= 5) finalVisible.add(t);
      });
    }
    if (authUser) {
      territories
        .filter(t => t.uid === authUser.uid || friendIdSet.has(t.uid))
        .forEach(territory => finalVisible.add(territory));
    }
    return Array.from(finalVisible);
  }, [territories, currentLocation, loading, authUser, spatialHash, friendIdSet]);

  const friendSpots = useMemo(() => {
    const spots = new Map<string, { uid: string; name: string; color: string; lat: number; lng: number; live: boolean }>();
    territories.forEach(t => {
      if (!friendIdSet.has(t.uid) || !t.coordinates?.length) return;
      if (spots.has(t.uid)) return;
      spots.set(t.uid, { uid: t.uid, name: t.user?.displayName || 'Friend', color: t.user?.territoryColor || '#3b82f6', lat: t.coordinates[0].lat, lng: t.coordinates[0].lng, live: false });
    });
    friendLive.forEach(live => {
      const existing = spots.get(live.uid);
      spots.set(live.uid, { uid: live.uid, name: live.displayName || existing?.name || 'Friend', color: live.territoryColor || existing?.color || '#3b82f6', lat: live.lat, lng: live.lng, live: true });
    });
    return Array.from(spots.values());
  }, [territories, friendIdSet, friendLive]);

  const contestedZones = useMemo(() => {
    const zones: { id: string; geometry: any; users: any[] }[] = [];
    if (visibleTerritories.length < 2) return zones;
    for (let i = 0; i < visibleTerritories.length; i++) {
      for (let j = i + 1; j < visibleTerritories.length; j++) {
        const t1 = visibleTerritories[i], t2 = visibleTerritories[j];
        if (t1.coordinates.length >= 3 && t2.coordinates.length >= 3) {
          try {
            const coords1 = t1.coordinates.map(c => [c.lng, c.lat]); coords1.push([...coords1[0]]);
            const poly1 = turf.polygon([coords1]);
            const coords2 = t2.coordinates.map(c => [c.lng, c.lat]); coords2.push([...coords2[0]]);
            const poly2 = turf.polygon([coords2]);
            const intersection = turf.intersect(turf.featureCollection([poly1, poly2]));
            if (intersection) zones.push({ id: `${t1.id || t1.uid}-${t2.id || t2.uid}`, geometry: intersection.geometry, users: [t1.user, t2.user] });
          } catch (e) { console.error("Error calculating intersection:", e); }
        }
      }
    }
    return zones;
  }, [visibleTerritories]);

  const { distance, territoryArea, territoryPolygon } = useMemo(() => {
    let dist = 0, area = 0, polygon: [number, number][] | null = null;
    if (trail.length > 1) {
      const line = turf.lineString(trail.map(p => [p.lng, p.lat]));
      dist = turf.length(line, { units: 'kilometers' });
      if (trail.length >= 3) {
        const points = turf.featureCollection(trail.map(p => turf.point([p.lng, p.lat])));
        const hull = turf.convex(points);
        if (hull) { area = turf.area(hull); const coords = hull.geometry.coordinates[0]; polygon = coords.map(c => [c[1], c[0]] as [number, number]); }
      }
    }
    return { distance, territoryArea: area, territoryPolygon: polygon };
  }, [trail]);

  const formatTime = (seconds: number) => { const m = Math.floor(seconds / 60); const s = seconds % 60; return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`; };
  const formatPace = (distanceKm: number, seconds: number) => { if (distanceKm === 0 || seconds === 0) return "0:00"; const paceSeconds = seconds / distanceKm; const m = Math.floor(paceSeconds / 60); const s = Math.floor(paceSeconds % 60); return `${m}:${s.toString().padStart(2, '0')}`; };
  const [newAchievements, setNewAchievements] = useState<string[]>([]);
  const [showLocationDisclosure, setShowLocationDisclosure] = useState(false);
  const needsLocationPrompt = !locationGranted(permission) && permission !== 'checking' && !locationPromptDismissed;
  const locationVariant = permission === 'disabled' ? 'services-off' : 'entry';
  const allowLocation = async () => {
    if (permission === 'disabled') { await capacitorGPS.openSettings(); return; }
    const access = await requestPermission();
    if (access === 'precise' || access === 'approximate') { setLocationPromptDismissed(false); setFollowUser(true); setRecenterTick(tick => tick + 1); return; }
    if (access === 'denied') await capacitorGPS.openSettings();
  };
  const beginRun = () => { triggerHaptic(40); trackEvent(AnalyticsEvents.RUN_STARTED); startRun(); };
  const notifiedUsersRef = React.useRef<Set<string>>(new Set());
  useEffect(() => { if (!isRunning) notifiedUsersRef.current.clear(); }, [isRunning]);
  useEffect(() => {
    if (!isRunning || !territoryPolygon || !authUser || !userProfile) return;
    try {
      const currentPolyCoords = territoryPolygon.map(p => [p[1], p[0]]); currentPolyCoords.push([...currentPolyCoords[0]]);
      const currentPoly = turf.polygon([currentPolyCoords]);
      visibleTerritories.forEach(t => {
        if (t.uid === authUser.uid) return;
        if (notifiedUsersRef.current.has(t.uid)) return;
        if (t.coordinates.length >= 3) {
          const tCoords = t.coordinates.map(c => [c.lng, c.lat]); tCoords.push([...tCoords[0]]);
          const tPoly = turf.polygon([tCoords]);
          const intersection = turf.intersect(turf.featureCollection([currentPoly, tPoly]));
          if (intersection) {
            import('../services/notificationService').then(({ sendNotification }) => {
              sendNotification(t.uid, 'territory_contested', `${userProfile.displayName} is contesting your territory!`, authUser.uid, { lat: currentLocation.lat, lng: currentLocation.lng });
            });
            notifiedUsersRef.current.add(t.uid);
          }
        }
      });
    } catch (_e) { /* ignore */ }
  }, [territoryPolygon, visibleTerritories, isRunning, authUser, userProfile]);

  const handleFinishRun = async () => {
    if (!authUser || !userProfile) return;
    if (trail.length < 2) { endRun(); resetRun(); clearLiveLocation(authUser.uid).catch(() => undefined); return; }
    trackEvent(AnalyticsEvents.RUN_COMPLETED, { distance_km: distance, area_m2: territoryArea, duration_sec: elapsedTime, has_territory: !!territoryPolygon });
    setIsSaving(true);
    try {
      const unlockedAchievements = await saveRunSession(userProfile, trail, distance * 1000, territoryPolygon, territoryArea);
      if (territoryPolygon && territoryPolygon.length >= 3) {
        trackEvent(AnalyticsEvents.TERRITORY_CLAIMED, { area_m2: territoryArea, distance_km: distance });
        let center = currentLocation || { lat: 0, lng: 0 };
        try { const tCoords = territoryPolygon.map(c => [c[1], c[0]]); tCoords.push([...tCoords[0]]); const poly = turf.polygon([tCoords]); const centroid = turf.centroid(poly); center = { lat: centroid.geometry.coordinates[1], lng: centroid.geometry.coordinates[0] }; } catch (_e) { /* fallback */ }
        import('../services/notificationService').then(({ sendNotification }) => {
          notifiedUsersRef.current.forEach(targetUid => {
            sendNotification(targetUid, 'territory_lost', `${userProfile.displayName} has claimed part of your territory!`, authUser.uid, center);
          });
        });
      }
      const nextStreak = calculateNextStreak(userProfile);
      setSummaryData({ distance, area: territoryArea, streak: nextStreak.currentStreak });
      if (unlockedAchievements && unlockedAchievements.length > 0) {
        unlockedAchievements.forEach(ach => { trackEvent(AnalyticsEvents.ACHIEVEMENT_UNLOCKED, { achievement_id: ach }); });
        setNewAchievements(unlockedAchievements); triggerHaptic([40, 60, 80]);
      } else { triggerHaptic(50); }
      if (nextStreak.currentStreak > 0 && [7, 14, 30, 60, 100].includes(nextStreak.currentStreak)) {
        trackEvent(AnalyticsEvents.STREAK_MILESTONE, { streak_days: nextStreak.currentStreak });
      }
      setSaveError(null); setShowSummary(true); clearLiveLocation(authUser.uid).catch(() => undefined); resetRun();
    } catch (err) { console.error("Failed to save run:", err); setSaveError("Failed to save run. Please check your connection and try again."); }
    finally { setIsSaving(false); }
  };

  if (isSaving) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-slate-100/80 dark:bg-[#050505]/80 backdrop-blur-md z-[2000] fixed inset-0">
        <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mb-4" />
        <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">Conquering territory...</h2>
        <p className="text-slate-500 dark:text-slate-400">Saving your run data</p>
      </div>
    );
  }

  if (showSummary) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-slate-100/80 dark:bg-[#050505]/80 backdrop-blur-md p-4 relative overflow-hidden animate-in fade-in duration-500 z-[2000]">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none mix-blend-screen" />
        <div className="text-center space-y-8 max-w-sm w-full glass-panel bg-white/90 dark:bg-black/40 p-10 rounded-[2.5rem] relative z-10 shadow-[0_20px_60px_rgba(0,0,0,0.1)] dark:shadow-[0_0_50px_rgba(0,0,0,0.5)] border border-black/10 dark:border-white/10">
          <div className="mx-auto w-24 h-24 bg-emerald-500/10 rounded-full flex items-center justify-center mb-8 border border-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
            <CheckCircle2 className="h-12 w-12 text-emerald-400 drop-shadow-[0_0_15px_rgba(52,211,153,0.5)]" />
          </div>
          <h2 className="text-4xl font-display font-bold text-slate-900 dark:text-white tracking-tight">Sector Secured</h2>
          <div className="grid grid-cols-2 gap-4 my-8">
            <div className="bg-black/5 dark:bg-white/5 p-6 rounded-3xl border border-black/5 dark:border-white/5 backdrop-blur-sm transition-transform hover:scale-105">
              <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-[0.2em] font-semibold mb-2">Distance</p>
              <p className="text-3xl font-display font-bold text-slate-900 dark:text-white">{summaryData.distance.toFixed(2)} <span className="text-sm text-slate-600 dark:text-slate-400 font-sans">km</span></p>
            </div>
            <div className="bg-black/5 dark:bg-white/5 p-6 rounded-3xl border border-black/5 dark:border-white/5 backdrop-blur-sm transition-transform hover:scale-105">
              <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-[0.2em] font-semibold mb-2">Territory</p>
              <p className="text-3xl font-display font-bold text-glow" style={{ color: userProfile?.territoryColor }}>
                {Math.round(summaryData.area).toLocaleString()} <span className="text-sm text-slate-600 dark:text-slate-400 font-sans">m²</span>
              </p>
            </div>
          </div>
          {summaryData.streak > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-500/30 px-4 py-2 text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-[#FFB800]">
              <Flame className="h-4 w-4" /> <span>{summaryData.streak} Day Active Streak</span>
            </div>
          )}
          {coachAdvice && <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{coachAdvice}</p>}
          {newAchievements.length > 0 && (
            <div className="mb-8">
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-[0.2em] font-semibold mb-3">Achievements Unlocked</p>
              <div className="flex flex-wrap justify-center gap-2">
                {newAchievements.map(achId => <AchievementBadge key={achId} id={achId} size="md" />)}
              </div>
            </div>
          )}
          <button onClick={() => { setShowSummary(false); setNewAchievements([]); }} className="w-full rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-black px-4 py-4 text-xs font-bold uppercase tracking-[0.2em] hover:bg-slate-800 dark:hover:bg-slate-200 transition-all duration-300 shadow-[0_0_30px_rgba(0,0,0,0.15)] dark:shadow-[0_0_30px_rgba(255,255,255,0.15)] hover:scale-[0.98]">Initialize Next Run</button>
        </div>
      </div>
    );
  }

  // Main render with scrollable dashboard
  return (
    <>
      <A11yAudit enabled={process.env.NODE_ENV === 'development'} />
      {needsLocationPrompt && (
        <LocationDisclosure variant={locationVariant} onCancel={() => setLocationPromptDismissed(true)} onAccept={() => { void allowLocation(); }} />
      )}
      {showLocationDisclosure && (
        <LocationDisclosure variant="run" onCancel={() => setShowLocationDisclosure(false)} onAccept={() => { localStorage.setItem(LOCATION_CONSENT_KEY, '1'); setShowLocationDisclosure(false); beginRun(); }} />
      )}
      <main aria-label="Game Screen" className="relative h-[100dvh] w-full bg-slate-100 dark:bg-[#050505] flex flex-col overflow-hidden">
        {/* Top Navigation Bar */}
        <header aria-label="Status Bar" className="absolute top-0 left-0 right-0 z-[1000] flex items-center justify-between p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pointer-events-none">
          <div role="status" aria-live="polite" className="pointer-events-auto flex items-center gap-3 glass-panel bg-white/90 dark:bg-black/40 px-5 py-3 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.1)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)] border border-black/10 dark:border-white/10">
            <div className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span></div>
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 tracking-[0.2em] uppercase">{isTracking ? (accuracy && accuracy <= 100 ? `GPS ${Math.round(accuracy)}m` : 'GPS Active') : 'Locating...'}</span>
          </div>
          {!isRunning && !isPaused && (
            <div className="pointer-events-auto flex items-center gap-2">
              <PWAInstallButton variant="compact" />
              <button onClick={() => { setForceTutorial(true); setShowWelcome(true); }} aria-label="Show Tutorial" className="flex items-center gap-2 glass-panel bg-white/90 dark:bg-black/40 px-4 py-3 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.1)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)] border border-black/10 dark:border-white/10 hover:bg-white dark:hover:bg-black/60 transition-colors">
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 tracking-[0.2em] uppercase">Tour</span>
              </button>
              <button onClick={simulateRun} aria-label="Simulate GPS Run" className="flex items-center gap-2 glass-panel bg-white/90 dark:bg-black/40 px-4 py-3 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.1)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)] border border-black/10 dark:border-white/10 hover:bg-white dark:hover:bg-black/60 transition-colors">
                <Navigation aria-hidden="true" className="h-3.5 w-3.5 text-slate-700 dark:text-slate-200" />
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 tracking-[0.2em] uppercase">Simulate</span>
              </button>
            </div>
          )}
        </header>

        {permission === 'approximate' && !error && !saveError && (
          <button type="button" onClick={() => { void capacitorGPS.openSettings(); }} className="absolute top-28 left-1/2 z-[1000] w-[90%] max-w-md -translate-x-1/2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-left text-xs font-medium text-amber-800 dark:text-amber-200">
            Precise location is off, so the map can be off by a city block. Tap to turn on Precise.
          </button>
        )}

        {(error || saveError) && (
          <section role="alert" aria-live="assertive" className="absolute top-28 left-1/2 -translate-x-1/2 z-[1000] glass-panel bg-slate-100/80 dark:bg-[#050505]/80 border-red-500/20 px-6 py-5 rounded-[2rem] flex items-center gap-5 w-[90%] max-w-md shadow-[0_20px_40px_rgba(239,68,68,0.15)] backdrop-blur-xl">
            <div className="bg-red-500/10 p-3 rounded-2xl border border-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.2)]"><AlertTriangle className="h-6 w-6 text-red-500 dark:text-red-400" /></div>
            <div className="flex-1">
              <h3 className="text-sm font-display font-bold text-red-600 dark:text-red-100 tracking-wide">{saveError ? 'Save Failed' : !locationGranted(permission) && permission !== 'checking' ? 'Location needed' : 'GPS Signal Lost'}</h3>
              <p className="text-xs text-red-500/80 dark:text-red-200/60 mt-1 font-medium tracking-wide">{saveError || error || 'Allow location to center the map on you.'}</p>
              {!saveError && !locationGranted(permission) && permission !== 'checking' && (
                <button type="button" onClick={() => { setLocationPromptDismissed(false); void allowLocation(); }} className="mt-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">Allow location</button>
              )}
            </div>
            {saveError && <button onClick={() => setSaveError(null)} aria-label="Dismiss save error" className="p-1.5 rounded-full text-red-400 hover:bg-red-500/10"><X className="h-4 w-4" /></button>}
          </section>
        )}

        {activeTab === 'map' && coachAdvice && !isRunning && !isPaused && !(error || saveError) && friendSpots.length === 0 && (
          <div className="absolute top-24 left-4 right-4 z-[900] pointer-events-none">
            <div className="pointer-events-auto mx-auto max-w-md glass-panel bg-white/90 dark:bg-black/40 px-4 py-3 rounded-2xl border border-black/10 dark:border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-300">Tactician</p>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{coachAdvice}</p>
            </div>
          </div>
        )}

        {loading && currentLocation && (
          <div role="status" aria-busy="true" className="absolute top-28 left-1/2 -translate-x-1/2 z-[1000] glass-panel bg-white/90 dark:bg-black/40 px-6 py-3 rounded-full flex items-center gap-4 shadow-[0_10px_30px_rgba(0,0,0,0.1)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)] border border-black/10 dark:border-white/10">
            <Loader2 className="h-5 w-5 animate-spin text-teal-500 dark:text-teal-400" />
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-[0.2em]">Syncing Map...</span>
          </div>
        )}

        {/* SCROLLABLE CONTENT: Map at top, Dashboard below */}
        <div 
          ref={scrollContainerRef}
          className="absolute inset-0 z-0 overflow-y-auto overscroll-contain"
          onScroll={(e) => setScrollY(e.currentTarget.scrollTop)}
        >
          {/* MAP SECTION - Takes top portion */}
          <section aria-label="Interactive Map Area" className="relative min-h-[60vh] w-full flex-shrink-0">
            <MapContainer 
              ref={(map) => { if (map) setMapInstance(map); }}
              center={[currentLocation?.lat ?? 20, currentLocation?.lng ?? 0]} 
              zoom={currentLocation ? 17 : 2}
              maxZoom={19}
              className={`territory-map h-[60vh] w-full ${isDarkMode ? 'territory-map-dark bg-[#0e1116]' : 'bg-slate-100'}`}
              zoomControl={false}
            >
              <ZoomControl position="bottomleft" />
              <FitMapToFrame />
              <StopFollowOnDrag onDrag={stopFollow} />
              <TileLayer attribution={MAP_TILE_ATTRIBUTION} url={MAP_TILE_URL} maxZoom={19} />
              {currentLocation && <FollowUser lat={currentLocation.lat} lng={currentLocation.lng} enabled={followUser} recenterTick={recenterTick} />}
              
              {!loading && visibleTerritories.map((territory, index) => {
                const polyCoords = territory.coordinates.map(c => [c.lat, c.lng] as [number, number]);
                const isCurrentUser = territory.uid === authUser?.uid;
                const color = territory.user?.territoryColor || '#3b82f6';
                let centroid: [number, number] | null = null;
                if (polyCoords.length >= 3) {
                  try {
                    const turfCoords = polyCoords.map(c => [c[1], c[0]]); turfCoords.push([...turfCoords[0]]);
                    const polygon = turf.polygon([turfCoords]); const center = turf.centroid(polygon);
                    centroid = [center.geometry.coordinates[1], center.geometry.coordinates[0]];
                  } catch (_e) { centroid = polyCoords[0]; }
                } else if (polyCoords.length > 0) { centroid = polyCoords[0]; }
                const initial = (territory.user?.displayName || 'U').charAt(0).toUpperCase();
                const originalStrength = territory.strength || 0;
                const strength = calculateDecayedStrength(originalStrength, territory.lastUpdated);
                const strengthLevel = getStrengthLevel(strength);
                const labelIcon = L.divIcon({
                  className: 'bg-transparent border-none',
                  html: `<div class="territory-label"><div class="relative flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold shadow-inner" style="background-color: ${color}">${escapeHtml(initial)}<div class="absolute -bottom-1 -right-1 bg-slate-900 rounded-full p-0.5 border border-slate-700 shadow-sm flex items-center justify-center">${getTerritoryBadgeSVG(territory.user)}</div></div><span class="px-1.5 font-display font-bold tracking-tight text-white drop-shadow-md">${escapeHtml(territory.user?.displayName || 'Unknown')}</span><div class="flex items-center gap-0.5 bg-black/40 backdrop-blur-sm rounded-full px-1.5 py-0.5 ml-0.5 border border-white/10"><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-yellow-500"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg><span class="text-[9px] font-bold text-white">${strength}</span></div></div>`,
                  iconSize: [0, 0], iconAnchor: [0, 0]
                });
                const level = Math.floor((territory.user?.totalDistance || 0) / 10) + 1;
                const achs = territory.user?.achievements || [];
                return (
                  <React.Fragment key={territory.id || `${territory.uid}-${index}`}>
                    <TerritoryPolygon positions={polyCoords} color={color} strength={strengthLevel} isContested={false} pathOptions={{ dashArray: isCurrentUser ? '5, 5' : undefined }}>
                      <Popup className="modern-territory-popup" closeButton={false}>
                        <div className="glass-panel bg-white/95 dark:bg-[#111]/95 backdrop-blur-xl p-4 rounded-2xl border border-black/10 dark:border-white/10 shadow-2xl min-w-[200px]">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-inner shrink-0" style={{ backgroundColor: color }}>{initial}</div>
                            <div className="min-w-0"><h4 className="font-display font-bold text-slate-900 dark:text-white text-base leading-tight truncate">{territory.user?.displayName || 'Unknown'}</h4><p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">Level {level} Runner</p></div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 mb-3">
                            <div className="bg-black/5 dark:bg-white/5 rounded-xl p-2 text-center"><p className="text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Power</p><p className="font-mono font-bold text-slate-900 dark:text-white text-sm" style={{ color }}>{strength}</p></div>
                            <div className="bg-black/5 dark:bg-white/5 rounded-xl p-2 text-center"><p className="text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Distance</p><p className="font-mono font-bold text-slate-900 dark:text-white text-sm">{(territory.user?.totalDistance || 0).toFixed(1)}<span className="text-[10px] text-slate-500 font-sans ml-0.5">km</span></p></div>
                          </div>
                          {achs.length > 0 && (
                            <div className="pt-2 border-t border-black/5 dark:border-white/5">
                              <p className="text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Achievements</p>
                              <div className="flex flex-wrap gap-1">{achs.slice(0, 3).map(achId => <AchievementBadge key={achId} id={achId} size="sm" />)}{achs.length > 3 && <span className="text-[10px] text-slate-500 flex items-center pl-1 font-bold">+{achs.length - 3}</span>}</div>
                            </div>
                          )}
                        </div>
                      </Popup>
                    </TerritoryPolygon>
                    {centroid && <Marker position={centroid} icon={labelIcon} interactive={false} />}
                  </React.Fragment>
                );
              })}
              
              {contestedZones.map((zone) => {
                if (zone.geometry.type === 'Polygon') {
                  const positions = zone.geometry.coordinates[0].map((c: number[]) => [c[1], c[0]] as [number, number]);
                  return (
                    <Polygon key={zone.id} positions={positions} pathOptions={{ color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.6, weight: 2, dashArray: '4, 4', className: 'animate-pulse' }}>
                      <Popup className="modern-territory-popup" closeButton={false}>
                        <div className="glass-panel bg-red-500/90 backdrop-blur-xl p-3 rounded-2xl border border-red-400/50 shadow-2xl min-w-[150px] text-center">
                          <AlertTriangle className="w-6 h-6 text-white mx-auto mb-1" /><h4 className="font-display font-bold text-white text-sm uppercase tracking-wider">Contested Zone</h4><p className="text-[10px] text-red-100 font-medium mt-1">{escapeHtml(zone.users[0]?.displayName || 'Unknown')} vs {escapeHtml(zone.users[1]?.displayName || 'Unknown')}</p>
                        </div>
                      </Popup>
                    </Polygon>
                  );
                }
                return null;
              })}

              {territoryPolygon && (
                <TerritoryPolygon positions={territoryPolygon} color={userProfile?.territoryColor || '#3b82f6'} strength="medium" pathOptions={{ fillOpacity: 0.5, weight: 3 }} />
              )}

              {currentLocation && accuracy != null && accuracy > 0 && accuracy <= 100 && (
                <Circle center={[currentLocation.lat, currentLocation.lng]} radius={accuracy} pathOptions={{ color: userProfile?.territoryColor || '#3b82f6', weight: 1, fillColor: userProfile?.territoryColor || '#3b82f6', fillOpacity: 0.12 }} />
              )}
              {currentLocation && <Marker position={[currentLocation.lat, currentLocation.lng]} icon={createPulsingIcon(userProfile?.territoryColor || '#3b82f6')}>
                <Popup><div className="text-center"><p className="font-bold text-slate-900">{userProfile?.displayName || 'You'}</p><p className="text-xs text-slate-600">{accuracy && accuracy <= 100 ? `Accurate to ${Math.round(accuracy)} m` : 'Current location'}</p></div></Popup>
              </Marker>}

              {friendLive.map(friend => (
                <Marker key={`live-${friend.uid}`} position={[friend.lat, friend.lng]} icon={createPulsingIcon(friend.territoryColor || '#f59e0b')}>
                  <Tooltip permanent direction="top" offset={[0, -8]} className="friend-live-tip">{friend.displayName} · running</Tooltip>
                  <Popup><div className="text-center"><p className="font-bold text-slate-900">{friend.displayName}</p><p className="text-xs text-slate-600">Live run · {Math.round(friend.accuracy)} m</p></div></Popup>
                </Marker>
              ))}
            </MapContainer>

            {/* Map overlay stats - compact */}
            <div className="absolute bottom-4 left-4 right-4 z-10 pointer-events-none">
              <div className="pointer-events-auto mx-auto max-w-md glass-panel bg-white/90 dark:bg-black/40 px-4 py-3 rounded-2xl border border-black/10 dark:border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div><p className="text-2xl font-bold font-mono text-white" style={{ color: COLORS.cyan, fontFamily: "'JetBrains Mono', monospace" }}>{distance.toFixed(2)}</p><p className="text-[9px] text-white/50 uppercase tracking-wider">km</p></div>
                  <div><p className="text-2xl font-bold font-mono text-white" style={{ color: COLORS.amber, fontFamily: "'JetBrains Mono', monospace" }}>{formatTime(elapsedTime)}</p><p className="text-[9px] text-white/50 uppercase tracking-wider">Time</p></div>
                  <div><p className="text-2xl font-bold font-mono text-white" style={{ color: COLORS.emerald, fontFamily: "'JetBrains Mono', monospace" }}>{Math.round(territoryArea)}</p><p className="text-[9px] text-white/50 uppercase tracking-wider">m²</p></div>
                  <div><p className="text-2xl font-bold font-mono text-white" style={{ color: COLORS.violet, fontFamily: "'JetBrains Mono', monospace" }}>{formatPace(distance, elapsedTime)}</p><p className="text-[9px] text-white/50 uppercase tracking-wider">/km</p></div>
                </div>
              </div>
            </div>
          </section>

          {/* DASHBOARD SECTION - Scrolls up from bottom */}
          <section aria-label="Analytics Dashboard" className="relative px-4 pb-24 pt-4">
            {/* Dashboard Header */}
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-display font-bold text-white tracking-tight">Dashboard</h1>
                <p className="text-sm text-white/50 mt-1">{userProfile?.displayName}'s territory analytics</p>
              </div>
              <div className="flex items-center gap-2">
                <button className="glass-panel bg-white/90 dark:bg-black/40 px-4 py-2 rounded-xl border border-white/10 text-sm font-medium text-white/80 hover:bg-white/10 dark:hover:bg-white/5 transition-colors">Week</button>
                <button className="glass-panel bg-white/90 dark:bg-black/40 px-4 py-2 rounded-xl border border-white/10 text-sm font-medium text-white/40 hover:bg-white/10 dark:hover:bg-white/5 transition-colors">Month</button>
                <button className="glass-panel bg-white/90 dark:bg-black/40 px-4 py-2 rounded-xl border border-white/10 text-sm font-medium text-white/40 hover:bg-white/10 dark:hover:bg-white/5 transition-colors">Year</button>
              </div>
            </div>

            {/* Key Stats Grid */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              <StatCard icon={Activity} label="Total Distance" value={userProfile?.totalDistance?.toFixed(1) || '0'} unit="km" color={COLORS.cyan} trend={{ value: 12, label: 'vs last month' }} />
              <StatCard icon={Target} label="Total Runs" value={userProfile?.totalRuns || 0} color={COLORS.amber} trend={{ value: 8, label: 'vs last month' }} />
              <StatCard icon={MapPin} label="Territory" value={userTerritoryStats.totalArea.toFixed(2)} unit="km²" color={COLORS.emerald} trend={{ value: 15, label: 'vs last month' }} />
              <StatCard icon={Zap} label="Avg Power" value={userTerritoryStats.avgStrength} color={COLORS.violet} trend={{ value: 5, label: 'vs last month' }} />
            </div>

            {/* Charts Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              <WeeklyDistanceChart sessions={sessions} />
              <MonthlyProgressChart sessions={sessions} />
            </div>

            {/* Charts Row 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              <PaceDistributionChart sessions={sessions} />
              <TerritoryBreakdown territories={territories || []} authUser={authUser} />
            </div>

            {/* Streak & Achievements */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              <StreakRing currentStreak={userProfile?.currentStreak || 0} longestStreak={userProfile?.longestStreak || 0} />
              <AchievementProgress user={userProfile} />
            </div>

            {/* Recent Runs */}
            <RecentRunsList sessions={sessions} />

            {/* Bottom spacing for tab bar */}
            <div className="h-24" />
          </section>
        </div>

        {/* Bottom Tab Bar */}
        <NavigationTabBar activeTab={activeTab} onTabChange={setActiveTab} />

        {isRunning || isPaused ? (
          <BottomHUD
            isRunning={isRunning}
            isPaused={isPaused}
            distance={distance.toFixed(2)}
            pace={formatPace(distance, elapsedTime)}
            time={formatTime(elapsedTime)}
            area={Math.round(territoryArea).toLocaleString()}
            onStart={beginRun}
            onPause={pauseRun}
            onResume={resumeRun}
            onStop={handleFinishRun}
          />
        ) : null}

        {activeNotification && (
          <RivalAlertBanner 
            rivalName={activeNotification.data?.rivalName || 'Rival'} 
            territoryName={activeNotification.data?.territoryName || 'Territory'} 
            timeAgo="Just now"
            color={activeNotification.data?.color || '#FF3CAC'}
            onAction={handleDefend}
          />
        )}

        {activeTab === 'leaderboard' && <Leaderboard users={leaderboardUsers} userProfile={userProfile} onClose={() => setActiveTab('map')} />}
        {activeTab === 'history' && <RunHistory />}
        {activeTab === 'profile' && userProfile && (
          <ProfileCard 
            name={userProfile.displayName}
            level={Math.floor((userProfile.totalDistance || 0) / 10) + 1}
            xp={(userProfile.totalDistance || 0) % 10}
            nextLevelXp={10}
            avatarUrl={userProfile.photoURL}
            totalDistance={userProfile.totalDistance || 0}
            totalRuns={userProfile.totalRuns || 0}
            territoryControlled={userTerritoryStats.totalArea}
            avgStrength={userTerritoryStats.avgStrength}
            currentStreak={userProfile.currentStreak || 0}
            longestStreak={userProfile.longestStreak || 0}
            lastRunDate={userProfile.lastRunDate}
            achievements={userProfile.achievements}
            color={userProfile.territoryColor}
          />
        )}
        {activeTab === 'settings' && <ProfileSettings />}
        {activeTab === 'social' && <SocialScreen onClose={() => setActiveTab('map')} />}
        {showWelcome && userProfile && (
          <WelcomeScreen
            user={userProfile}
            onClose={handleCloseWelcome}
          />
        )}
        {forceTutorial && (
          <OnboardingScreen
            onComplete={handleCloseWelcome}
          />
        )}
      </main>
    </>
  );
}