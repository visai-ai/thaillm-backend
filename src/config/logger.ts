import pino from 'pino'
import appConfig from './appConfig'

const isDevelopment = appConfig.appEnv === 'development'

// Pino logger configuration
export const logger = pino(
  {
    name: 'bdi-backend',
    level: isDevelopment ? 'debug' : 'info',
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
      req: pino.stdSerializers.req,
      res: pino.stdSerializers.res,
    },
    formatters: {
      level: (label: string) => {
        return { level: label }
      }
    }
  },
  isDevelopment 
    ? pino.transport({
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
          singleLine: false,
          hideObject: false,
        }
      })
    : undefined
)

// Helper function to safely serialize errors for logging
export const logError = (error: unknown, message: string, context?: Record<string, any>) => {
  const errorObj = error instanceof Error ? { err: error } : { error: String(error) }
  logger.error({ ...errorObj, ...context }, message)
}

// Helper function to safely log with context
export const logWithContext = (level: 'info' | 'warn' | 'error' | 'debug', context: Record<string, any>, message: string) => {
  const safeContext = Object.fromEntries(
    Object.entries(context).map(([key, value]) => [
      key,
      value instanceof Error ? { message: value.message, stack: value.stack } : value
    ])
  )
  logger[level](safeContext, message)
}

export default logger
