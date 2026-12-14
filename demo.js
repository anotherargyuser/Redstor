import {randomBytes} from 'node:crypto'
Object.assign(process.env,{ADMIN_KEY:randomBytes(24).toString('base64url'),DATA_KEY:randomBytes(32).toString('hex'),DEMO:'1',STORAGE:'memory',HOST:'127.0.0.1',PORT:'3000',ORIGIN:'http://localhost:3000',GOOGLE_ID:'',GOOGLE_SECRET:''})
await import('./server.js')
console.log('Clave temporal de la demo:',process.env.ADMIN_KEY)
