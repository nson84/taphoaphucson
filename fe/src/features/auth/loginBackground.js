import { useEffect, useState } from 'react'

const STORE = 'appearance'
const KEY = 'login-background'

async function withAppearanceStore(mode, operation) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('phuc-son-preferences', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = operation(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export function saveLoginBackground(image) {
  return withAppearanceStore('readwrite', (store) => (
    image ? store.put(image, KEY) : store.delete(KEY)
  ))
}

export function useLoginBackground() {
  const [image, setImage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [readError, setReadError] = useState(false)

  useEffect(() => {
    let active = true
    withAppearanceStore('readonly', (store) => store.get(KEY))
      .then((saved) => { if (active) setImage(saved instanceof Blob ? saved : null) })
      .catch(() => { if (active) setReadError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  return { image, setImage, loading, readError }
}

export function useBackgroundUrl(image) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (!image) {
      setUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(image)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [image])

  return url
}
