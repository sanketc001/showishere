import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { api } from './api'
import type { City, Meta } from './types'

type CityCtx = {
  city: City | null
  citySlug: string
  setCity: (slug: string) => void
  pickerOpen: boolean
  openPicker: () => void
  closePicker: () => void
}

const Ctx = createContext<CityCtx>(null as unknown as CityCtx)
const KEY = 'sih_city'

export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: () => api<Meta>('/meta'), staleTime: 10 * 60_000 })
}

export function CityProvider({ children }: { children: ReactNode }) {
  const [citySlug, setSlug] = useState(() => localStorage.getItem(KEY) || 'kolkata')
  const [pickerOpen, setPickerOpen] = useState(false)
  const { data } = useMeta()
  const city = data?.cities.find((c) => c.slug === citySlug) || null
  const setCity = (slug: string) => {
    localStorage.setItem(KEY, slug)
    setSlug(slug)
    setPickerOpen(false)
  }
  return (
    <Ctx.Provider value={{ city, citySlug, setCity, pickerOpen, openPicker: () => setPickerOpen(true), closePicker: () => setPickerOpen(false) }}>
      {children}
    </Ctx.Provider>
  )
}

export const useCity = () => useContext(Ctx)
