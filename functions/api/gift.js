const TTL = 30 * 24 * 60 * 60 * 1000
const MAX_BODY = 6 * 1024 * 1024
const MAX_AUDIO = 8 * 1024 * 1024
const PREFIX = 'wish:'

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
})

const makeId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16)
const jsonKey = id => `${PREFIX}${id}:json`
const audioKey = id => `${PREFIX}${id}:audio`

async function readGift(env, key) {
  if (env.GIFTS_R2) {
    try {
      const object = await env.GIFTS_R2.get(key)
      if (object) return {
        body: object.body,
        type: object.httpMetadata?.contentType,
        createdAt: Number(object.customMetadata?.createdAt || 0),
      }
    } catch {}
  }
  if (env.GIFTS_KV) {
    const entry = await env.GIFTS_KV.getWithMetadata(key, 'stream')
    if (entry?.value) return {
      body: entry.value,
      type: entry.metadata?.type,
      createdAt: Number(entry.metadata?.createdAt || 0),
    }
  }
  return null
}

async function writeGift(env, key, body, type) {
  const createdAt = Date.now()
  if (env.GIFTS_R2) {
    await env.GIFTS_R2.put(key, body, {
      httpMetadata: { contentType: type },
      customMetadata: { createdAt: String(createdAt), type },
    })
    return
  }
  await env.GIFTS_KV.put(key, body, { metadata: { createdAt, type } })
}

async function removeGift(env, key) {
  const jobs = []
  if (env.GIFTS_R2) jobs.push(env.GIFTS_R2.delete(key))
  if (env.GIFTS_KV) jobs.push(env.GIFTS_KV.delete(key))
  await Promise.all(jobs)
}

export async function onRequest(context) {
  const { request, env } = context
  if (!env.GIFTS_R2 && !env.GIFTS_KV) return json(500, { error: 'no-storage' })

  const url = new URL(request.url)
  const id = url.searchParams.get('id') || ''

  if (request.method === 'POST') {
    const length = Number(request.headers.get('content-length') || 0)
    if (length > MAX_BODY) return json(413, { error: 'too-large' })
    const newId = makeId()
    await writeGift(env, jsonKey(newId), request.body, 'application/json')
    return json(200, { id: newId })
  }

  if (!/^[a-f0-9]{16}$/.test(id)) return json(400, { error: 'bad-id' })

  if (request.method === 'GET') {
    const audio = url.searchParams.get('audio') === '1'
    const key = audio ? audioKey(id) : jsonKey(id)
    const entry = await readGift(env, key)
    if (!entry) return json(404, { error: audio ? 'audio-not-found' : 'not-found' })
    if (entry.createdAt && Date.now() - entry.createdAt > TTL) {
      await removeGift(env, key)
      return json(410, { error: 'expired' })
    }
    return new Response(entry.body, {
      headers: {
        'content-type': entry.type || (audio ? 'audio/mpeg' : 'application/json'),
        'cache-control': audio ? 'public, max-age=86400' : 'no-store',
      },
    })
  }

  if (request.method === 'PUT') {
    const type = request.headers.get('content-type') || ''
    if (!/^audio\//.test(type)) return json(415, { error: 'bad-audio' })
    const length = Number(request.headers.get('content-length') || 0)
    if (length > MAX_AUDIO) return json(413, { error: 'audio-too-large' })
    await writeGift(env, audioKey(id), request.body, type)
    return json(200, { ok: true })
  }

  if (request.method === 'DELETE') {
    await removeGift(env, jsonKey(id))
    await removeGift(env, audioKey(id))
    return json(200, { ok: true })
  }

  return json(405, { error: 'method' })
}
