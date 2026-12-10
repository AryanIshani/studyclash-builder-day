// StudyClash solo practice: three hand-written cell-biology questions.
// Self-contained: no imports, no network, no backend. Styles are scoped
// under .sc-practice and injected once.
//
// Usage:
//   import { mountPractice } from './practice'
//   const unmount = mountPractice(el, () => showHome())
// Call the returned function to remove the practice view.

type Question = {
  prompt: string
  choices: string[]
  answer: number
  explanation: string
}

const QUESTIONS: readonly Question[] = [
  {
    prompt: 'Where is most of a eukaryotic cell’s DNA stored?',
    choices: ['Ribosome', 'Cell membrane', 'Nucleus', 'Lysosome'],
    answer: 2,
    explanation:
      'In eukaryotic cells, most DNA is packed into chromosomes inside the nucleus, separated from the cytoplasm by the nuclear envelope.',
  },
  {
    prompt: 'Which structure controls what enters and leaves an animal cell?',
    choices: ['Cell wall', 'Nucleus', 'Cell membrane', 'Cytoplasm'],
    answer: 2,
    explanation:
      'The cell membrane is a selectively permeable phospholipid bilayer that regulates what crosses it; animal cells have no cell wall.',
  },
  {
    prompt: 'Where are proteins assembled from amino acids?',
    choices: ['Ribosomes', 'Vacuole', 'Nucleolus', 'Centrioles'],
    answer: 0,
    explanation:
      'Ribosomes read messenger RNA and link amino acids into a protein chain.',
  },
]

const STYLE_ID = 'sc-practice-style'
const CSS = `
.sc-practice{--sc-text:var(--ink,#f7f3e9);--sc-muted:var(--muted,#b3aea3);--sc-lime:var(--lime,#dafa76);--sc-line:var(--line,#494743);--sc-surface:#1b1b19;--sc-on-lime:#101010;--sc-good:#7ee08a;--sc-bad:#ff8a7a;
  width:min(100%,40rem);margin:clamp(1.7rem,5vw,3rem) auto;padding:0 1rem;font:inherit;background:transparent;color:var(--sc-text);box-sizing:border-box}
.sc-practice *{box-sizing:border-box}
.sc-practice .sc-top{display:flex;justify-content:space-between;align-items:center;gap:.5rem;margin-bottom:1rem}
.sc-practice .sc-label{font-size:.8rem;color:var(--sc-muted)}
.sc-practice h2{font-size:1.2rem;line-height:1.35;margin:0 0 1rem;color:var(--sc-text)}
.sc-practice .sc-choices{display:grid;gap:.5rem;margin:0;padding:0;list-style:none}
.sc-practice button{font:inherit;cursor:pointer;border-radius:.6rem;border:1px solid var(--sc-line);background:var(--sc-surface);color:var(--sc-text);padding:.75rem 1rem;min-height:44px}
.sc-practice button:focus-visible{outline:2px solid var(--sc-lime);outline-offset:2px}
.sc-practice .sc-choice{width:100%;text-align:left}
.sc-practice .sc-choice:not(:disabled):hover{border-color:var(--sc-lime)}
.sc-practice .sc-choice:disabled{cursor:default;opacity:.6}
.sc-practice .sc-choice.sc-correct,.sc-practice .sc-choice.sc-wrong{opacity:1}
.sc-practice .sc-correct{border-color:var(--sc-good);background:rgba(126,224,138,.14)}
.sc-practice .sc-correct::before{content:"✓ ";color:var(--sc-good)}
.sc-practice .sc-wrong{border-color:var(--sc-bad);background:rgba(255,138,122,.14)}
.sc-practice .sc-wrong::before{content:"✗ ";color:var(--sc-bad)}
.sc-practice .sc-feedback{margin:1rem 0;line-height:1.45}
.sc-practice .sc-feedback strong{display:block;margin-bottom:.25rem}
.sc-practice .sc-primary{background:var(--sc-lime);border-color:var(--sc-lime);color:var(--sc-on-lime);font-weight:600}
.sc-practice .sc-primary:hover{filter:brightness(1.08)}
.sc-practice .sc-actions{display:flex;gap:.5rem;flex-wrap:wrap}
.sc-practice .sc-link{border:none;background:transparent;padding:.5rem 0;text-decoration:underline;min-height:auto}
.sc-practice .sc-score{font-size:2rem;font-weight:700;margin:.5rem 0;color:var(--sc-lime)}
`

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function mountPractice(
  container: HTMLElement,
  onBack: () => void,
): () => void {
  injectStyles()

  const root = el('section', 'sc-practice')
  root.setAttribute('aria-label', 'Solo practice')
  container.replaceChildren(root)

  let index = 0
  let score = 0

  function header(): HTMLElement {
    const top = el('div', 'sc-top')
    const back = el('button', 'sc-link', '← Back')
    back.type = 'button'
    back.addEventListener('click', () => {
      unmount()
      onBack()
    })
    const label = el(
      'span',
      'sc-label',
      'Practice · hand-written demo questions',
    )
    top.append(back, label)
    return top
  }

  function renderQuestion(): void {
    const q = QUESTIONS[index]
    let locked = false

    const progress = el(
      'p',
      'sc-label',
      `Question ${index + 1} of ${QUESTIONS.length}`,
    )
    const title = el('h2', undefined, q.prompt)
    const list = el('ul', 'sc-choices')
    const feedback = el('div', 'sc-feedback')
    feedback.setAttribute('aria-live', 'polite')
    const actions = el('div', 'sc-actions')

    const buttons = q.choices.map((choice, i) => {
      const li = el('li')
      const btn = el('button', 'sc-choice', choice)
      btn.type = 'button'
      btn.addEventListener('click', () => choose(i))
      li.appendChild(btn)
      list.appendChild(li)
      return btn
    })

    function choose(i: number): void {
      if (locked) return // ignore double-clicks and repeat answers
      locked = true
      const correct = i === q.answer
      if (correct) score++

      buttons.forEach((b, j) => {
        b.disabled = true
        if (j === q.answer) b.classList.add('sc-correct')
        else if (j === i) b.classList.add('sc-wrong')
      })
      buttons[i].setAttribute('aria-pressed', 'true')

      feedback.replaceChildren(
        el(
          'strong',
          undefined,
          correct
            ? 'Correct!'
            : `Not quite. The answer is ${q.choices[q.answer]}.`,
        ),
        el('span', undefined, q.explanation),
      )

      const last = index === QUESTIONS.length - 1
      const next = el(
        'button',
        'sc-primary',
        last ? 'See results' : 'Next question',
      )
      next.type = 'button'
      next.addEventListener('click', () => {
        if (last) {
          renderResults()
        } else {
          index++
          renderQuestion()
        }
      })
      actions.replaceChildren(next)
      next.focus()
    }

    root.replaceChildren(header(), progress, title, list, feedback, actions)
    buttons[0]?.focus()
  }

  function renderResults(): void {
    const heading = el('h2', undefined, 'Practice complete')
    const result = el('p', 'sc-score', `${score} / ${QUESTIONS.length}`)
    const note = el(
      'p',
      'sc-feedback',
      score === QUESTIONS.length
        ? 'All correct. Nice work.'
        : 'Review the explanations above, then try again.',
    )
    note.setAttribute('aria-live', 'polite')

    const actions = el('div', 'sc-actions')
    const replay = el('button', 'sc-primary', 'Replay')
    replay.type = 'button'
    replay.addEventListener('click', () => {
      index = 0
      score = 0
      renderQuestion()
    })
    const back = el('button', undefined, 'Back')
    back.type = 'button'
    back.addEventListener('click', () => {
      unmount()
      onBack()
    })
    actions.append(replay, back)

    root.replaceChildren(header(), heading, result, note, actions)
    replay.focus()
  }

  function unmount(): void {
    root.remove()
  }

  renderQuestion()
  return unmount
}
