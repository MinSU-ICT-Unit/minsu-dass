import { FormSelect } from './form-controls'
import { updateViewParams, useViewUrl } from '../../lib/viewUrl'

const pageSizes = [10, 25, 50, 100]

export function useTablePage<T>(key: string, rows: T[]) {
  const { searchParams } = useViewUrl()
  const size = Number(searchParams.get(key + '.size'))
  const perPage = pageSizes.includes(size) ? size : 10
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage))
  const requested = Number(searchParams.get(key + '.page'))
  const page = Number.isSafeInteger(requested) ? Math.min(pageCount, Math.max(1, requested)) : 1
  const offset = (page - 1) * perPage
  return {
    rows: rows.slice(offset, offset + perPage),
    controls: <div className="table-pagination overflow-x-auto border-t border-slate-200">
      <div className="flex w-max min-w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-3 text-sm">
      <span aria-live="polite">{rows.length ? `${offset + 1}–${Math.min(offset + perPage, rows.length)} of ${rows.length}` : '0 records'}</span>
      <div className="flex items-center gap-2">
        <label className="flex shrink-0 items-center gap-2">Rows per page
          <FormSelect value={perPage} onValueChange={value => updateViewParams({ [key + '.size']: value, [key + '.page']: null })}>
            {pageSizes.map(size => <option key={size}>{size}</option>)}
          </FormSelect>
        </label>
        <button type="button" className="outline-button disabled:opacity-40" disabled={page === 1} onClick={() => updateViewParams({ [key + '.page']: String(page - 1) })}>Previous</button>
        <span>Page {page} of {pageCount}</span>
        <button type="button" className="outline-button disabled:opacity-40" disabled={page === pageCount} onClick={() => updateViewParams({ [key + '.page']: String(page + 1) })}>Next</button>
      </div>
      </div>
    </div>,
  }
}
