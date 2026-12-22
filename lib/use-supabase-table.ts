'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'

export function useSupabaseTable<T extends { id: string }>(
  table: string,
  orderCol = 'created_at',
  ascending = false
) {
  const [data, setData] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const supabaseRef = useRef(createClient())
  const supabase = supabaseRef.current

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data: rows, error: err } = await supabase
      .from(table)
      .select('*')
      .order(orderCol, { ascending })
    if (err) {
      setError(err.message)
      setData([])
    } else {
      setData((rows as T[]) || [])
    }
    setLoading(false)
  }, [supabase, table, orderCol, ascending])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const create = async (row: Partial<T>) => {
    const { data: newRow, error: err } = await supabase
      .from(table)
      .insert(row)
      .select('*')
    if (err) throw new Error(err.message)
    const created = (newRow as T[])[0]
    setData((d) => [created, ...d])
    return created
  }

  /** Insert many rows in one request, so either all of them land or none do. */
  const createMany = async (rows: Partial<T>[]) => {
    if (rows.length === 0) return []
    const { data: newRows, error: err } = await supabase
      .from(table)
      .insert(rows)
      .select('*')
    if (err) throw new Error(err.message)
    const created = (newRows as T[]) || []
    setData((d) => [...created, ...d])
    return created
  }

  const update = async (id: string, updates: Partial<T>) => {
    const { data: updated, error: err } = await supabase
      .from(table)
      .update(updates)
      .eq('id', id)
      .select('*')
    if (err) throw new Error(err.message)
    const updatedRow = (updated as T[])[0]
    setData((d) => d.map((r) => (r.id === id ? updatedRow : r)))
    return updatedRow
  }

  /**
   * Apply the same patch to many rows in one request — what the admin bulk
   * actions use. Returns the updated rows; an empty id list is a no-op.
   */
  const updateMany = async (ids: string[], updates: Partial<T>) => {
    if (ids.length === 0) return []
    const { data: updated, error: err } = await supabase
      .from(table)
      .update(updates)
      .in('id', ids)
      .select('*')
    if (err) throw new Error(err.message)
    const rows = (updated as T[]) || []
    const byId = new Map(rows.map((r) => [r.id, r]))
    setData((d) => d.map((r) => byId.get(r.id) ?? r))
    return rows
  }

  const remove = async (id: string) => {
    const { error: err } = await supabase.from(table).delete().eq('id', id)
    if (err) throw new Error(err.message)
    setData((d) => d.filter((r) => r.id !== id))
  }

  return { data, loading, error, refetch: fetchData, create, createMany, update, updateMany, remove }
}
