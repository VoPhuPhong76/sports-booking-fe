/// <reference types="node" />
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { webcrypto } from 'node:crypto'

Object.defineProperty(crypto, 'subtle', { value: webcrypto.subtle })

afterEach(() => {
  cleanup()
})

// jsdom has one document; real cross-tab locking is covered by Playwright.
Object.defineProperty(navigator, 'locks', {
  configurable: true,
  value: {
    request: async (_name: string, options: unknown, callback: () => Promise<void>) =>
      typeof options === 'function' ? options() : callback(),
  },
})
