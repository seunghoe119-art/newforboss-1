import { createClient } from '@supabase/supabase-js';
import { startOfWeek, endOfWeek, format } from 'date-fns';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || import.meta.env.SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function getTodayDrillCount(drillId: string) {
  const date = getKSTDate();
  try {
    const { data, error } = await supabase
      .from('drill_counts')
      .select('*')
      .eq('drill_id', drillId)
      .eq('date', date)
      .single();

    if (error) {
      if (error.code === 'PGRST116') { // No rows found
        return { count: 0, best_duration: 0, total_sets: 0 };
      }
      if (error.code === 'PGRST204' || error.code === 'PGRST205') { // Table not found
        console.warn('Supabase table "drill_counts" not found. Please create it using the SQL Editor.');
        return { count: 0, best_duration: 0, total_sets: 0 };
      }
      console.error('Error fetching drill count:', error);
      return { count: 0, best_duration: 0, total_sets: 0 };
    }

    return data || { count: 0, best_duration: 0, total_sets: 0 };
  } catch (err) {
    console.error('Unexpected error in getTodayDrillCount:', err);
    return { count: 0, best_duration: 0, total_sets: 0 };
  }
}

export async function updateDrillCount(drillId: string, count: number, duration?: number) {
  const date = getKSTDate();
  
  try {
    // First, check if record exists
    const { data: existing, error: fetchError } = await supabase
      .from('drill_counts')
      .select('*')
      .eq('drill_id', drillId)
      .eq('date', date)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      if (fetchError.code === 'PGRST204' || fetchError.code === 'PGRST205') {
        console.warn('Supabase table "drill_counts" not found. Cannot update.');
        return;
      }
      throw fetchError;
    }

    if (existing) {
      const updateData: any = { count };
      if (duration !== undefined && duration > 0) {
        updateData.total_sets = (existing.total_sets || 0) + 1;
        updateData.last_duration = duration;
        // 기존 히스토리에 새 세션 추가
        const oldHistory = Array.isArray(existing.session_history) ? existing.session_history : [];
        updateData.session_history = [...oldHistory, { count, duration }];
        
        if (existing.best_duration === 0 || (duration < existing.best_duration)) {
          updateData.best_duration = duration;
        }
      }
      
      const { error } = await supabase
        .from('drill_counts')
        .update(updateData)
        .eq('id', existing.id);
        
      if (error) throw error;
    } else {
      const insertData: any = {
        drill_id: drillId,
        count,
        date: date,
        total_sets: (duration !== undefined && duration > 0) ? 1 : 0,
        best_duration: (duration !== undefined && duration > 0) ? duration : 0,
        session_history: (duration !== undefined && duration > 0) ? [{ count, duration }] : []
      };
      
      const { error } = await supabase
        .from('drill_counts')
        .insert(insertData);
        
      if (error) throw error;
    }
  } catch (err) {
    console.error('Failed to update drill count:', err);
  }
}

function getKSTDate() {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(now.getTime() + kstOffset);
  
  // If before 2 AM, it's considered previous day's data
  if (kstNow.getUTCHours() < 2) {
    kstNow.setUTCDate(kstNow.getUTCDate() - 1);
  }
  
  const yyyy = kstNow.getUTCFullYear();
  const mm = String(kstNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kstNow.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function getStudyStats() {
  const date = getKSTDate();
  const { data, error } = await supabase
    .from('study_stats')
    .select('*')
    .eq('date', date)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Error fetching study stats:', error);
    return { date, goal: 'Not set', time: '0:00', stopwatch_running: false, stopwatch_start_time: null, stopwatch_accumulated_ms: 0 };
  }

  return data || { date, goal: 'Not set', time: '0:00', stopwatch_running: false, stopwatch_start_time: null, stopwatch_accumulated_ms: 0 };
}

export async function updateStopwatchState(running: boolean, startTime: string | null, accumulatedMs: number) {
  const date = getKSTDate();
  try {
    const { data: existing } = await supabase
      .from('study_stats')
      .select('id')
      .eq('date', date)
      .single();

    const updateData = { 
      date,
      stopwatch_running: running, 
      stopwatch_start_time: startTime, 
      stopwatch_accumulated_ms: Math.floor(accumulatedMs) 
    };

    if (existing) {
      const { error } = await supabase
        .from('study_stats')
        .update(updateData)
        .eq('id', existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('study_stats')
        .insert(updateData);
      if (error) throw error;
    }
  } catch (err) {
    console.error('Failed to update stopwatch state:', err);
    throw err;
  }
}

export async function updateStudyStats(goal: string, time: string) {
  const date = getKSTDate();
  const { data: existing } = await supabase
    .from('study_stats')
    .select('id')
    .eq('date', date)
    .single();

  if (existing) {
    const { error } = await supabase
      .from('study_stats')
      .update({ goal, time })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('study_stats')
      .insert({ date, goal, time });
    if (error) throw error;
  }
}

export async function getWeeklyStudyTotal() {
  const todayStr = getKSTDate();
  
  const parts = todayStr.split('-');
  const todayDate = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
  const dayOfWeek = todayDate.getUTCDay();
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  
  const monday = new Date(todayDate);
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  
  const startDate = monday.toISOString().split('T')[0];
  const endDate = sunday.toISOString().split('T')[0];
  
  const { data, error } = await supabase
    .from('study_stats')
    .select('stopwatch_accumulated_ms')
    .gte('date', startDate)
    .lte('date', endDate);
    
  if (error) {
    console.error('Error fetching weekly total:', error);
    return 0;
  }
  
  return data.reduce((acc, curr) => acc + (curr.stopwatch_accumulated_ms || 0), 0);
}
