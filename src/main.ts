import './style.css'
import { supabase, type Invitation, type Room } from './backend'
import { mountPractice } from './practice'
import type { RealtimeChannel } from '@supabase/supabase-js'

const app = document.querySelector<HTMLElement>('#app')!
const nicknames = ['Comet', 'Orbit', 'Nova', 'Pulsar']
const storageKey = 'studyclash-active-room'
let room: Room | null = null
let userId = ''
let code = ''
let channel: RealtimeChannel | undefined
let connected = false
let busy = false
let submitting = false
let selectedChoice: number | null = null
let notesOpen = false
let practiceOpen = false
const choices = ['Nucleus', 'Mitochondria', 'Cell membrane', 'Ribosome']
let mode: 'create' | 'join' = new URLSearchParams(location.search).has('code') ? 'join' : 'create'
let typedCode = (new URLSearchParams(location.search).get('code') ?? '').toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 12)
const nicknamesByMode = { create: 'Comet', join: 'Orbit' }

function shell(content: string) {
  app.innerHTML = `
    <header class="site-header">
      <a class="brand" href="/" aria-label="StudyClash home"><img src="/icon.svg" alt="" width="34" height="34"> StudyClash</a>
      <span class="format">LIVE 1V1</span>
    </header>
    ${content}
    <footer>StudyClash <span>·</span> Built for Supabase Builder Day Toronto</footer>
  `
}

function home() {
  shell(`
    <div class="landing">
      <section class="hero" aria-labelledby="hero-title">
        <h1 id="hero-title">Study.<br>Clash.</h1>
        <p class="intro">Two friends. One question. See who gets it right, then find out what to review.</p>
        <p class="topic"><strong>Cell Biology</strong><small>Fictional demo notes · 1 hand-written question</small></p>
      </section>
      <section class="lobby" aria-labelledby="lobby-title">
        <h2 id="lobby-title">Enter the lobby</h2>
        <div class="switch" role="group" aria-label="Room action">
          <button type="button" data-mode="create" aria-pressed="${mode === 'create'}">Create room</button>
          <button type="button" data-mode="join" aria-pressed="${mode === 'join'}">Join room</button>
        </div>
        <form id="lobby-form">
          <label for="nickname">Demo nickname</label>
          <select id="nickname" name="nickname">${nicknames.map(name =>
            `<option${name === nicknamesByMode[mode] ? ' selected' : ''}>${name}</option>`).join('')}</select>
          ${mode === 'join' ? `<label for="invite">Room code</label>
          <input id="invite" name="invite" value="${typedCode}" required maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Enter 12-character code">` : ''}
          <button class="primary" type="submit" ${supabase ? '' : 'disabled'}>${mode === 'create' ? 'Create private room' : 'Join private room'} <span aria-hidden="true">↗</span></button>
          <p class="feedback" role="status">${supabase ? '' : 'Add the Supabase URL and publishable key to connect the lobby.'}</p>
        </form>
        <button class="text-button" id="solo-practice" type="button">Solo practice: 3 quick questions</button>
      </section>
    </div>
  `)

  app.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button => {
    button.addEventListener('click', () => {
      if (busy) return
      mode = button.dataset.mode === 'join' ? 'join' : 'create'
      home()
      app.querySelector<HTMLButtonElement>(`[data-mode="${mode}"]`)?.focus()
    })
  })
  app.querySelector('#nickname')!.addEventListener('change', event => {
    nicknamesByMode[mode] = (event.target as HTMLSelectElement).value
  })
  app.querySelector('#invite')?.addEventListener('input', event => {
    const input = event.target as HTMLInputElement
    typedCode = input.value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 12)
    input.value = typedCode
  })
  app.querySelector<HTMLFormElement>('#lobby-form')!.addEventListener('submit', enterRoom)
  app.querySelector('#solo-practice')!.addEventListener('click', () => {
    if (busy) return
    practiceOpen = true
    shell('<div id="practice-view"></div>')
    mountPractice(app.querySelector<HTMLElement>('#practice-view')!, () => {
      practiceOpen = false
      home()
      app.querySelector<HTMLButtonElement>('#solo-practice')?.focus()
    })
  })
}

function feedback(message: string) {
  const target = app.querySelector('.feedback')
  if (target) target.textContent = message
}

async function enterRoom(event: SubmitEvent) {
  event.preventDefault()
  if (busy || !supabase) return
  const button = (event.currentTarget as HTMLFormElement).querySelector<HTMLButtonElement>('button[type="submit"]')!
  busy = true
  button.disabled = true
  feedback('Connecting…')
  try {
    const current = await supabase.auth.getSession()
    if (current.error) throw current.error
    let session = current.data.session
    if (!session) {
      const signIn = await supabase.auth.signInAnonymously()
      if (signIn.error) throw signIn.error
      session = signIn.data.session
    }
    if (!session) throw new Error('Could not start a player session.')
    userId = session.user.id
    const { data, error } = await supabase.rpc('studyclash_open_room', {
      p_nickname: nicknamesByMode[mode], p_code: mode === 'join' ? typedCode : null,
    })
    if (error) throw error
    const invitation = data as Invitation
    code = invitation.code ?? ''
    rememberRoom(invitation.room.id)
    if (location.search) history.replaceState(null, '', location.pathname)
    showRoom(invitation.room)
    subscribe(invitation.room.id)
  } catch (error) {
    feedback(messageFor(error))
  } finally {
    busy = false
    button.disabled = false
  }
}

function messageFor(error: unknown) {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : 'Something went wrong. Please try again.'
}

function rememberRoom(id: string) {
  sessionStorage.setItem(storageKey, JSON.stringify({ id, code }))
}

function showRoom(next: Room) {
  if (room?.id === next.id && room.version >= next.version) return
  room = next
  renderRoom()
}

function renderRoom() {
  if (!room) return
  const { host_name, guest_name, host_ready, guest_ready, result } = room
  const isHost = userId === room.host_id
  const ready = isHost ? host_ready : guest_ready
  const names = [host_name, guest_name]
  const scores = result ? [result.host_score, result.guest_score] : []
  const title = result ? 'Round complete' : guest_name ? 'Cell Biology' : 'Invite your friend'
  const statuses = [
    host_ready ? 'Locked in' : 'Choosing',
    guest_name ? guest_ready ? 'Locked in' : 'Choosing' : 'Waiting to join',
  ]
  shell(`
    <section class="room" aria-labelledby="room-title">
      <p class="eyebrow">${result ? 'FINAL SCORE' : guest_name ? 'ONE-QUESTION DUEL' : 'PRIVATE ROOM'}</p>
      <h1 id="room-title" tabindex="-1">${title}</h1>
      <div class="players" aria-live="polite">
        ${names.map((name, index) => `
          ${index === 1 ? '<span class="versus" aria-hidden="true">VS</span>' : ''}
          <div class="player">
            <small>${index === (isHost ? 0 : 1) ? 'YOU' : 'OPPONENT'}</small>
            <strong>${name ?? 'Open seat'}</strong>
            ${result ? `<b class="score">${scores[index]}<small>/ 1</small></b>` :
              `<span class="player-status"><span aria-hidden="true">${statuses[index] === 'Locked in' ? '✓' : '○'}</span> ${statuses[index]}</span>`}
          </div>
        `).join('')}
      </div>
      ${!guest_name && code ? `<p>Send this room code to your friend.</p>
        <div class="invite-box">
          <code aria-label="Room code">${code}</code>
          <div class="invite-actions">
            <button class="primary" type="button" id="copy-link">Copy invite link</button>
            <button class="text-button" type="button" id="copy">Copy code</button>
          </div>
          <input id="invite-link" type="url" readonly hidden aria-label="Invite link">
        </div>
        <p class="room-status" role="status"></p>` : ''}
      ${result ? `
        <div class="result">
          <small>THE CORRECTION</small>
          <h2>${choices[result.correct_choice]}</h2>
          <p id="review-explanation"></p>
          <p class="review">Review in the notes <strong>Organelles and energy</strong></p>
        </div>
      ` : guest_name ? `
        <form id="answer-form">
          <fieldset ${ready || submitting ? 'disabled' : ''}>
            <legend>Which organelle produces most of the ATP during aerobic respiration?</legend>
            ${choices.map((choice, index) => `
              <label class="choice">
                <input type="radio" name="choice" value="${index}" ${selectedChoice === index ? 'checked' : ''} required>
                <span class="choice-letter" aria-hidden="true">${'ABCD'[index]}</span>
                <span>${choice}</span>
              </label>
            `).join('')}
          </fieldset>
          ${ready ? '<p class="wait-copy">Waiting for both answers to reveal the result.</p>' :
            `<button class="primary" type="submit" ${submitting ? 'disabled' : ''}>${submitting ? 'Locking…' : 'Lock answer'} <span aria-hidden="true">↗</span></button>`}
        </form>
      ` : ''}
      ${guest_name ? `<details class="notes" ${notesOpen ? 'open' : ''}>
        <summary>Fictional demo notes</summary>
        <p><strong>Organelles and energy.</strong> Cells use ATP to power their work. Aerobic respiration uses oxygen to release energy from nutrients. Organelles in a cell have specialized roles in processes such as respiration and protein assembly.</p>
      </details>` : ''}
      <p class="feedback" role="status"></p>
      <button class="text-button" id="leave" type="button" ${submitting ? 'disabled' : ''}>Back to lobby</button>
    </section>
  `)
  if (result) app.querySelector('#review-explanation')!.textContent = result.explanation
  const notes = app.querySelector<HTMLDetailsElement>('.notes')
  notes?.addEventListener('toggle', () => { notesOpen = notes.open })
  const answer = app.querySelector<HTMLFormElement>('#answer-form')
  answer?.addEventListener('change', event => {
    selectedChoice = Number((event.target as HTMLInputElement).value)
  })
  answer?.addEventListener('submit', lockAnswer)
  updateConnection()
  app.querySelector('#copy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code)
      feedback('Code copied.')
    } catch {
      feedback('Select and copy the room code above.')
    }
  })
  app.querySelector('#copy-link')?.addEventListener('click', async () => {
    const invite = new URL(location.pathname, location.origin)
    invite.searchParams.set('code', code)
    try {
      await navigator.clipboard.writeText(invite.href)
      feedback('Invite link copied.')
    } catch {
      const field = app.querySelector<HTMLInputElement>('#invite-link')
      if (!field) return
      field.value = invite.href
      field.hidden = false
      field.focus()
      field.select()
      feedback('Copy the selected invite link.')
    }
  })
  app.querySelector('#leave')!.addEventListener('click', () => {
    if (channel && supabase) void supabase.removeChannel(channel)
    channel = undefined
    connected = false
    room = null
    selectedChoice = null
    notesOpen = false
    code = ''
    sessionStorage.removeItem(storageKey)
    home()
  })
}

async function lockAnswer(event: SubmitEvent) {
  event.preventDefault()
  if (!supabase || !room || submitting || selectedChoice === null) return
  const id = room.id
  const activeInput = document.activeElement instanceof HTMLElement
    ? document.activeElement : null
  submitting = true
  renderRoom()
  try {
    const { data, error } = await supabase.rpc('studyclash_lock_answer', {
      p_room_id: id, p_choice: selectedChoice,
    })
    if (error) throw error
    submitting = false
    showRoom(data as Room)
    renderRoom()
    app.querySelector<HTMLElement>('#room-title')?.focus()
  } catch (error) {
    submitting = false
    await refreshRoom(id)
    renderRoom()
    feedback(messageFor(error))
    if (activeInput?.getAttribute('type') === 'submit') {
      app.querySelector<HTMLElement>('#answer-form button[type="submit"]')?.focus()
    }
  }
}

function updateConnection() {
  const status = app.querySelector('.room-status')
  if (status) status.textContent = connected ? '● Live room connected' : 'Connecting to live room…'
}

function subscribe(id: string) {
  if (!supabase) return
  const client = supabase
  if (channel) void client.removeChannel(channel)
  const activeChannel = client.channel(`studyclash:${id}`)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'studyclash_rooms', filter: `id=eq.${id}`,
    }, ({ new: updated }) => {
      if (channel === activeChannel && room?.id === id) showRoom(updated as Room)
    })
  channel = activeChannel
  activeChannel.subscribe(status => {
    if (channel !== activeChannel) return
    connected = status === 'SUBSCRIBED'
    updateConnection()
    if (connected) void refreshRoom(id)
  })
}

async function refreshRoom(id: string) {
  if (!supabase) return
  const { data, error } = await supabase.from('studyclash_rooms').select('*').eq('id', id).maybeSingle()
  if (room?.id !== id) return
  if (error) feedback(messageFor(error))
  else if (data) showRoom(data as Room)
}

async function resume() {
  const saved = sessionStorage.getItem(storageKey)
  if (!supabase || !saved || location.search) return
  try {
    const remembered = JSON.parse(saved) as { id: string; code: string }
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const { data, error } = await supabase.from('studyclash_rooms').select('*').eq('id', remembered.id).maybeSingle()
    if (error) throw error
    if (!data || room || busy || practiceOpen) return
    userId = session.user.id
    code = /^[0-9A-F]{12}$/.test(remembered.code) ? remembered.code : ''
    showRoom(data as Room)
    subscribe(data.id)
  } catch (error) {
    feedback(messageFor(error))
  }
}

home()
void resume()
