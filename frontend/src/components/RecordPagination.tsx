import { useState } from 'react'
import { Button } from './ui'

const pageSize = 5

export function useRecordPage<T>(records: readonly T[], filter = '') {
  const [selection, setSelection] = useState({ filter, page: 1 })
  const pages = Math.max(1, Math.ceil(records.length / pageSize))
  const page = selection.filter === filter ? Math.min(selection.page, pages) : 1
  const start = (page - 1) * pageSize

  return {
    rows: records.slice(start, start + pageSize),
    pagination: {
      page, pages, total: records.length, start: start + 1,
      end: Math.min(start + pageSize, records.length),
      onPage: (next: number) => setSelection({ filter, page: next }),
    },
  }
}

export function RecordPagination({ page, pages, total, start, end, onPage }: {
  page: number; pages: number; total: number; start: number; end: number; onPage: (page: number) => void
}) {
  if (!total) return null

  return (
    <div className="admin-toolbar admin-pagination">
      <span role="status">{start}–{end} de {total} {total === 1 ? 'registro' : 'registros'}</span>
      {pages > 1 && <div className="dossier-filters" role="group" aria-label="Páginas de registros">
        <Button type="button" className="button-outline" disabled={page === 1}
          onClick={() => onPage(page - 1)}>Anterior</Button>
        <Button type="button" className="button-outline" disabled={page === pages}
          onClick={() => onPage(page + 1)}>Siguiente</Button>
      </div>}
    </div>
  )
}
