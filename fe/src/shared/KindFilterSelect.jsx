import {
  KIND_FILTER_ALL,
  KIND_FILTER_COMPANY,
  KIND_FILTER_PERSONAL,
} from './kindFilter'

const OPTIONS = [
  { value: KIND_FILTER_PERSONAL, label: 'Cá nhân' },
  { value: KIND_FILTER_COMPANY, label: 'Xưởng' },
  { value: KIND_FILTER_ALL, label: 'Cá nhân & Xưởng' },
]

export default function KindFilterSelect({ value, onChange }) {
  return (
    <select
      className="summary-kind-select"
      aria-label="Lọc loại khách"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
}
