import { randomInt } from 'node:crypto'
import { resolve } from 'node:path'
import { Server, Room, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import express from 'express'
import { HZ } from '../shared/game'
import { Simulation } from './simulation'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
class PierRoom extends Room {
  maxClients = 2
  maxMessagesPerSecond = 90
  private simulation!: Simulation

  async onCreate(options: { solo?: boolean; horde?: boolean; boss?: boolean; classic?: boolean }) {
    const solo = options?.solo === true
    this.maxClients = solo ? 1 : 2
    this.simulation = new Simulation(
      solo,
      options?.horde === true,
      options?.boss === true,
      options?.boss !== true && options?.horde !== true && options?.classic !== true,
    )
    this.roomId = Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join('')
    await this.setPrivate(true)
    this.onMessage('ready', (client) => this.simulation.ready(client.sessionId))
    this.onMessage('input', (client, input) => this.simulation.input(client.sessionId, input))
    this.setFixedTimestep(() => {
      for (const event of this.simulation.step()) this.broadcast('event', event)
      const state = this.simulation.state
      if (state.tick % 2 === 0) this.broadcast('snapshot', state)
    }, HZ)
  }

  onJoin(client: Client) {
    this.simulation.add(client.sessionId)
  }

  onLeave(client: Client) {
    this.simulation.remove(client.sessionId)
  }
}

const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT ?? 3000)
const server = new Server({
  greet: false,
  transport: new WebSocketTransport({ pingInterval: 2500, pingMaxRetries: 2, maxPayload: 8192 }),
  express: async (app) => {
    app.disable('x-powered-by')
    // Claim / explicitly so the Colyseus fallback page doesn't replace the game.
    app.get('/', (_req, _res, next) => next())
    if (dev) {
      const { createServer } = await import('vite')
      const vite = await createServer({ server: { middlewareMode: true, hmr: false } })
      app.use(vite.middlewares)
    } else {
      app.use(express.static(resolve('dist')))
    }
  },
})
server.define('kai', PierRoom)
await server.listen(port, '0.0.0.0')
console.log('Himmelsflut · http://localhost:' + port)
