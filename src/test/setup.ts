import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'

afterEach(() => {
  cleanup()
})

// findBy*/waitFor give up after 1 s by default. Role queries over a whole view are slow in jsdom,
// and on a busy CI runner that made tests fail intermittently; allow more time before failing.
configure({ asyncUtilTimeout: 5000 })
