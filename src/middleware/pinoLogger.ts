import { Context, Next } from 'hono'
import logger from '../config/logger'

export const pinoLogger = () => {
  return async (c: Context, next: Next) => {
    const start = Date.now()
    const method = c.req.method
    const url = c.req.url
    const userAgent = c.req.header('user-agent') || ''
    const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown'

    // Log the incoming request
    logger.info({
      method,
      url,
      userAgent,
      ip,
      type: 'request'
    }, `${method} ${url}`)

    await next()

    // Log the response
    const duration = Date.now() - start
    const status = c.res.status

    const logLevel = status >= 400 ? 'error' : status >= 300 ? 'warn' : 'info'
    
    logger[logLevel]({
      method,
      url,
      status,
      duration,
      ip,
      type: 'response'
    }, `${method} ${url} ${status} - ${duration}ms`)
  }
}

export default pinoLogger
