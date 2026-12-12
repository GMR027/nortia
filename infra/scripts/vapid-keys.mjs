// Genera un par de claves VAPID para Web Push.
// En simple: la clave pública se comparte con el navegador y la privada se
// queda en el servidor para firmar los avisos.
import { generateKeyPairSync } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
})

const spki = publicKey.export({ type: 'spki', format: 'der' })
const pkcs8 = privateKey.export({ type: 'pkcs8', format: 'der' })
const publicBytes = Buffer.from(spki).subarray(-65)
const privateBytes = Buffer.from(pkcs8).subarray(-32)

if (publicBytes.length !== 65 || privateBytes.length !== 32) {
  throw new Error('No pudimos generar las claves VAPID con el formato esperado.')
}

console.log(`VAPID_PUBLIC_KEY=${publicBytes.toString('base64url')}`)
console.log(`VAPID_PRIVATE_KEY=${privateBytes.toString('base64url')}`)
