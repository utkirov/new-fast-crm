import type { Role } from './shared/types'

declare module '#auth-utils' {
  interface User {
    id: number
    login: string
    name: string
    role: Role
  }
}

export {}
