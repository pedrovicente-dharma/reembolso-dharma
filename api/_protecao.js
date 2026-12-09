// Proteções contra uso indevido de POST /api/upload (endpoint público, sem login).
// São camadas de dificuldade, não autenticação: quem controla os headers consegue
// forjá-los. A barreira principal é o formato exigido em _validateUpload.js.

const JANELA_MS = 10 * 60 * 1000
const MAX_ENVIOS_POR_JANELA = 5
const MAX_IPS_RASTREADOS = 5000

// Em ambiente serverless cada instância tem a sua memória, então o limite é
// aproximado (best effort). Já segura rajadas vindas de um mesmo cliente.
const envios = new Map()

export function ipDoCliente(req) {
  const encaminhado = req.headers?.['x-forwarded-for']
  const primeiro = (Array.isArray(encaminhado) ? encaminhado[0] : encaminhado)?.split(',')[0]?.trim()
  return primeiro || req.socket?.remoteAddress || 'desconhecido'
}

export function excedeuLimite(ip, agora = Date.now()) {
  if (envios.size > MAX_IPS_RASTREADOS) {
    for (const [chave, marcas] of envios) {
      if (marcas.every((t) => agora - t >= JANELA_MS)) envios.delete(chave)
    }
  }
  const recentes = (envios.get(ip) ?? []).filter((t) => agora - t < JANELA_MS)
  if (recentes.length >= MAX_ENVIOS_POR_JANELA) {
    envios.set(ip, recentes)
    return true
  }
  recentes.push(agora)
  envios.set(ip, recentes)
  return false
}

export function limparLimite() {
  envios.clear()
}

// O navegador sempre manda Origin em POST via fetch. Aceita o próprio host do
// deploy (produção e previews) e localhost no desenvolvimento.
export function origemPermitida(req) {
  const origin = req.headers?.origin
  if (!origin) return false
  let hostOrigem
  try {
    hostOrigem = new URL(origin).host
  } catch {
    return false
  }
  const hostApi = req.headers?.host
  if (hostApi && hostOrigem === hostApi) return true
  const nome = hostOrigem.split(':')[0]
  return nome === 'localhost' || nome === '127.0.0.1'
}
