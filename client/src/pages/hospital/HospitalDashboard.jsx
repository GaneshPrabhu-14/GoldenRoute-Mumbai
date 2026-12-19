import { Settings2, Minus, Plus, Check, RotateCcw } from 'lucide-react'
import { time } from '../../api'

export default function Readiness({ h, needs, save, draft, set }) {
  const form = draft || h
  const stale = draft && draft.updated !== h.updated
  const invalid = form.icu > form.beds || form.beds === '' || form.icu === ''
  const patch = (values) => set({ ...form, ...values })
  async function submit(e) {
    e.preventDefault()
    if (stale || invalid) return
    if ((await save(form)) !== false) set(null)
  }
  return (
    <form className="card stack readiness" onSubmit={submit}>
      <div className="row">
        <h2>
          <Settings2 />
          Readiness
        </h2>
        <small>{draft ? 'Unsaved' : time(h.updated) + ' IST'}</small>
      </div>
      <label className="check receiving">
        Receiving pre-alerts
        <input
          type="checkbox"
          checked={form.open}
          onChange={(e) => patch({ open: e.target.checked })}
        />
      </label>
      <div className="pair resources">
        {['beds', 'icu'].map((k) => {
          const label = k === 'beds' ? 'Total free beds' : 'Free ICU beds'
          const max = k === 'icu' ? form.beds : 999
          return (
            <div key={k}>
              <label htmlFor={k}>{label}</label>
              <div className="counter">
                <button
                  type="button"
                  aria-label={'Decrease ' + label}
                  disabled={!form[k]}
                  onClick={() => patch({ [k]: form[k] - 1 })}
                >
                  <Minus />
                </button>
                <input
                  type="number"
                  required
                  id={k}
                  min="0"
                  max={max}
                  value={form[k]}
                  onChange={(e) =>
                    patch({ [k]: e.target.value === '' ? '' : +e.target.value })
                  }
                />
                <button
                  type="button"
                  aria-label={'Increase ' + label}
                  disabled={form[k] >= max}
                  onClick={() => patch({ [k]: +form[k] + 1 })}
                >
                  <Plus />
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <small className={invalid ? 'danger' : ''}>
        {invalid
          ? 'Enter both counts. ICU cannot exceed total.'
          : form.beds -
            form.icu +
            ' general + ' +
            form.icu +
            ' ICU = ' +
            form.beds +
            ' free beds'}
      </small>
      <strong>Available services</strong>
      <div className="services">
        {needs.map((n) => (
          <label key={n}>
            <input
              type="checkbox"
              checked={form.services.includes(n)}
              onChange={(e) =>
                patch({
                  services: e.target.checked
                    ? [...form.services, n]
                    : form.services.filter((s) => s !== n),
                })
              }
            />
            <span>
              <Check />
              {n.replace(' Emergency', '')}
            </span>
          </label>
        ))}
      </div>
      {stale && (
        <p className="previous">
          Capacity changed while you were editing. Load the latest values before
          saving.
        </p>
      )}
      <button disabled={!!stale || invalid}>Save readiness</button>
      {draft && (
        <button type="button" className="link" onClick={() => set(null)}>
          <RotateCcw />
          {stale ? 'Load latest values' : 'Discard edits'}
        </button>
      )}
    </form>
  )
}
