const notes: Record<string, number[]> = { '1': [880, 1108.73], '2': [660, 880], '3': [784, 988, 1174.66] }
let audioContext: AudioContext | undefined

export async function playNotificationSound(sound = '1') {
  const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Audio || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return
  const context = audioContext ??= new Audio()
  if (context.state === 'suspended') await context.resume()
  const sequence = notes[sound] ?? notes['1']
  const now = context.currentTime
  sequence.forEach((value, index) => {
    const start = now + 0.075 * index
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = value
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.linearRampToValueAtTime(0.12, start + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + 0.35)
  })
}
