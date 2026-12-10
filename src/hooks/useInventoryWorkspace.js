import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isLow, MAX_INTEGER, summarize } from '../domain.js'

export const viewLabels = {
  all: 'All products',
  id: 'Sorted by ID',
  price: 'Sorted by price',
  lowest: 'Lowest stock',
  search: 'Search results',
  name: 'Name search results',
  low: 'Low stock products',
}

export function useInventoryWorkspace(api, onNotice) {
  const [all, setAll] = useState(null)
  const [rows, setRows] = useState([])
  const [view, setView] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [searchMode, setSearchMode] = useState('id')
  const [activeSearch, setActiveSearch] = useState('')
  const [searchError, setSearchError] = useState('')
  const [updated, setUpdated] = useState(null)
  const [editor, setEditor] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const requestRef = useRef(null)
  const searchTimer = useRef(null)
  // Keep request intent separate from the last successful snapshot shown below.
  const requestedView = useRef({ view: 'all', query: '' })

  const load = useCallback(
    async (nextView = 'all', id = '') => {
      requestedView.current = { view: nextView, query: id }
      clearTimeout(searchTimer.current)
      requestRef.current?.abort()
      const controller = new AbortController()
      requestRef.current = controller
      setLoading(true)
      setError('')
      setSearchError('')
      try {
        const products = await api.all(controller.signal)
        let result = products
        if (nextView === 'id' || nextView === 'price')
          result = await api.sorted(nextView, controller.signal)
        if (nextView === 'low') result = products.filter(isLow)
        if (nextView === 'name')
          result = await api.searchByName(id, controller.signal)
        if (nextView === 'lowest') {
          try {
            result = await api.lowest(controller.signal)
          } catch (err) {
            if (err.status === 404) result = []
            else throw err
          }
        }
        if (nextView === 'search') {
          try {
            result = [await api.search(id, controller.signal)]
          } catch (err) {
            if (err.status === 404) result = []
            else throw err
          }
        }
        if (controller.signal.aborted) return
        setAll(products)
        setRows(result)
        setView(nextView)
        if (nextView === 'search' || nextView === 'name') setActiveSearch(id)
        setUpdated(new Date())
      } catch (err) {
        if (!controller.signal.aborted)
          setError(
            `Couldn’t load ${viewLabels[nextView].toLowerCase()}${id !== '' ? ` for “${id}”` : ''}. ${err.message}`,
          )
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    },
    [api],
  )

  useEffect(() => {
    load()
    return () => {
      requestRef.current?.abort()
      clearTimeout(searchTimer.current)
    }
  }, [load])

  const stats = useMemo(() => (all === null ? null : summarize(all)), [all])

  const refreshView = useCallback(() => {
    const { view: nextView, query } = requestedView.current
    return load(nextView, query)
  }, [load])

  const selectView = useCallback(
    (nextView) => {
      setSearch('')
      return load(nextView)
    },
    [load],
  )

  const showAll = useCallback(() => {
    setSearchMode('id')
    return selectView('all')
  }, [selectView])

  const save = useCallback(
    async (product, editing) => {
      await api.save(product, editing)
      setEditor(null)
      onNotice({
        message: `${product.name} ${editing ? 'updated' : 'added'} successfully.`,
      })
      await refreshView()
    },
    [api, onNotice, refreshView],
  )

  const confirmDelete = useCallback((product) => {
    setDeleting(product)
    setDeleteError('')
  }, [])

  const remove = useCallback(async () => {
    setDeleteBusy(true)
    setDeleteError('')
    try {
      await api.remove(deleting.id)
      onNotice({ message: `${deleting.name} deleted successfully.` })
      setDeleting(null)
      await refreshView()
    } catch (err) {
      setDeleteError(err.message)
    } finally {
      setDeleteBusy(false)
    }
  }, [api, deleting, onNotice, refreshView])

  const runSearch = useCallback(
    (value, mode) => {
      if (!value.trim()) return load('all')
      if (
        mode === 'id' &&
        (!/^\d+$/.test(value.trim()) || Number(value) > MAX_INTEGER)
      ) {
        requestRef.current?.abort()
        setSearchError(
          `Enter a product ID from 0 to ${MAX_INTEGER.toLocaleString('en')}.`,
        )
        setLoading(false)
        return
      }
      load(
        mode === 'name' ? 'name' : 'search',
        mode === 'name' ? value.trim() : Number(value),
      )
    },
    [load],
  )

  const queueSearch = useCallback(
    (value, mode = searchMode) => {
      setSearch(value)
      setSearchMode(mode)
      setSearchError('')
      clearTimeout(searchTimer.current)
      requestRef.current?.abort()
      setLoading(true)
      // Cancel superseded reads immediately; wait briefly before issuing the next query.
      searchTimer.current = setTimeout(() => runSearch(value, mode), 350)
    },
    [runSearch, searchMode],
  )

  const submitSearch = useCallback(
    (event) => {
      event.preventDefault()
      clearTimeout(searchTimer.current)
      runSearch(search, searchMode)
    },
    [runSearch, search, searchMode],
  )

  const openEditor = useCallback((product) => setEditor({ product }), [])
  const openNewEditor = useCallback(() => setEditor({}), [])
  const closeEditor = useCallback(() => setEditor(null), [])
  const closeDelete = useCallback(() => setDeleting(null), [])

  return {
    all,
    rows,
    view,
    stats,
    loading,
    error,
    search,
    searchMode,
    activeSearch,
    searchError,
    updated,
    editor,
    deleting,
    deleteBusy,
    deleteError,
    load,
    save,
    remove,
    queueSearch,
    submitSearch,
    showAll,
    selectView,
    refreshView,
    openEditor,
    openNewEditor,
    closeEditor,
    confirmDelete,
    closeDelete,
  }
}
