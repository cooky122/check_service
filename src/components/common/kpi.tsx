import type { LucideIcon } from 'lucide-react'

export function Kpi({ label, value, unit, icon: Icon }: { label: string; value: number; unit: string; icon: LucideIcon }) {
  return <div className="card kpi">
    <span className="icon-tile mint"><Icon size={18} strokeWidth={1.8} /></span>
    <span>{label}</span><strong>{value}<small>{unit}</small></strong>
  </div>
}
