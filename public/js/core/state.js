/**
 * core/state.js - data shared between pages (logged-in user + cached master lists).
 */
import { api } from './api.js';

export const state = { user: null, courses: null, teachers: null };

export async function getCourses() {
  if (!state.courses) state.courses = (await api('/courses')).data;
  return state.courses;
}
export async function getTeachers() {
  if (!state.teachers) state.teachers = (await api('/teachers')).data;
  return state.teachers;
}
export const courseOptions = (courses) => courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }));
export const invalidate = (key) => { state[key] = null; };
