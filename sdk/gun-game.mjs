// Gun game: a free-for-all deathmatch where every kill gives you the next gun. The knife comes last.
// Try it with: GAME_MODE=sdk/gun-game.mjs npm run classic
export const info = {
  name: 'Gun Game',
  version: '1.0.3',
  cover: 'guns',
  // The short one goes under the title, the long one below it. Both take Markdown.
  description: 'Free-for-all deathmatch. Every kill gives you the **next gun**, and a **knife kill** wins.',
  about: `
## How to win
1. Everybody starts with the Glock.
2. Each kill with your current gun gives you the next: pistols, shotguns, SMGs, rifles, a machine gun and the snipers.
3. Level 23 is the **knife**. The first knife kill there wins the match.

## Good to know
- Knife somebody earlier to **steal a level** from them.
- You come back 2 seconds after you fall, away from the others and with a short shield.
- Join late and you start level with the middle of the field.
- A match lasts up to 10 minutes. When time runs out, the highest level wins.
`,
  uses: ['weapons', 'players', 'damage', 'score', 'rules']
}

// Change these to make the game your own.
const ladder = ['glock18', 'usp', 'p228', 'fiveseven', 'elite', 'deagle', 'm3super90', 'xm1014', 'tmp', 'mac10', 'mp5',
  'ump45', 'p90', 'galil', 'famas', 'ak47', 'm4a1', 'sg552', 'aug', 'm249para', 'scout', 'awp', 'knife']
const minutes = 10, respawnSeconds = 2, shieldSeconds = 1.5, armor = 100

// Clear ground all over Dust2: x, y, z and the direction with the longest view, in degrees.
const spots = [[-1525,-575,130,345],[1413,2913,131,270],[-2037,2963,32,270],[1425,213,-191,120],[-437,1400,-124,180],
  [-2112,1150,32,0],[188,-625,2,60],[1400,1488,1,255],[400,2213,96,0],[-512,263,2,75],[-1225,2150,2,150],[575,638,2,45],
  [-1512,425,7,240],[-375,2363,-109,255],[-675,-762,135,180],[350,1400,0,180],[-1987,1963,3,90],[1175,2213,3,300],
  [1713,638,64,165],[-1412,1113,32,180],[-2125,-800,131,0],[-1475,2738,3,255],[663,-250,7,135],[250,138,2,270],
  [863,2613,96,225],[-450,-350,6,315],[1250,975,1,75],[-1687,-75,8,90],[-962,1425,-112,0],[-400,913,-32,270],
  [1575,1938,12,255],[1088,525,2,75]]

export function createMode(api) {
  const last = ladder.length - 1, seconds = n => Math.round(n * api.tickRate)
  // Those places are Dust2's. Any other map uses its own spawns.
  const starts = api.map.spawns.flat(), dust2 = starts.some(([x, y]) => x === -832 && y === -760)
  const grounds = dust2 ? spots : starts
  const title = code => code === 'knife' ? 'Knife' : api.shop[code].name
  let level = [], kills = [], used = [], shield = [], notes = [], placed = [], banner = null

  const equip = id => api.give(id, ladder[level[id]], {only: true})
  const note = (id, text, color) => { notes[id] = {text, color, until: api.match.frame + seconds(2.5)} }

  // Come back far from everybody, but not always in the same place.
  function place(player) {
    const others = api.match.players.filter(a => a.hp && a.id !== player.id && placed[a.id])
    const room = ([x, y, z]) => Math.min(9999, ...others.map(a => Math.hypot(a.p[0] - x, a.p[1] - y, a.p[2] - z)))
    const best = grounds.map(at => [room(at) + 400 * Math.random(), at]).sort((a, b) => b[0] - a[0])
    const [x, y, z, degrees] = best[0][1]
    placed[player.id] = true
    api.place(player.id, {at: [x, y, z + 1], velocity: [0, 0, 0], turn: degrees * Math.PI / 180 - player.yaw})
  }

  function climb(id) {
    level[id]++
    equip(id)
    if (level[id] === last) banner = {text: '{' + id + '} is on the knife', until: api.match.frame + seconds(4)}
  }

  // Highest level first, then most kills in this match. The game's own count goes on from match to match.
  const ranking = () => [...api.match.players].sort((a, b) => level[b.id] - level[a.id] || kills[b.id] - kills[a.id] || a.id - b.id)

  return {
    customObjective: true,
    lockedLoadout: true,
    freeForAll: true,

    round() {
      level = api.match.players.map(() => 0)
      kills = level.map(() => 0)
      used = []; shield = []; notes = []; placed = []; banner = null
      api.clock(seconds(minutes * 60))
    },

    spawn(player) {
      place(player)
      equip(player.id)
      api.health(player.id, 100, armor)
      shield[player.id] = Math.max(api.match.frame, api.match.freeze) + seconds(shieldSeconds)
    },

    // Whoever joins late takes over a bot. They start level with the middle of the field.
    join(player) {
      if (!level.length) return
      const others = api.match.players.filter(a => a.id !== player.id).map(a => level[a.id]).sort((a, b) => a - b)
      level[player.id] = Math.min(last - 1, others[others.length >> 1] ?? 0)
      kills[player.id] = 0
      equip(player.id)
    },

    // Nobody can hurt you in your first moments, until you hurt somebody yourself.
    damageScale({from, to}) {
      if (from === to) return 1
      if (api.match.frame < shield[to]) return 0
      shield[from] = 0
      return 1
    },

    death({from, to, weapon}) {
      api.after(seconds(respawnSeconds), () => api.respawn(to))
      if (from === to) return
      kills[from]++
      const knifed = weapon === 'knife', frame = api.match.frame
      if (level[from] === last) {
        if (knifed) api.finish(api.match.players[from].team, '{' + from + '} wins the gun game')
        return
      }
      if (knifed) {
        if (level[to]) level[to]--
        note(from, 'You stole a level from {' + to + '}', '#9fe08a')
        note(to, '{' + from + '} stole a level from you', '#ff8a70')
      } else if (weapon === ladder[level[from]]) used[from] = {weapon, frame}
      // One shell can kill two: the second still counts, though the first already gave the next gun.
      else if (used[from]?.weapon !== weapon || used[from].frame !== frame) return
      climb(from)
    },

    timeout() {
      const [first] = ranking()
      api.finish(first.team, 'Time is up. {' + first.id + '} wins with level ' + (level[first.id] + 1))
    },

    state: () => ({level, goal: ladder.length}),

    hud() {
      const {players, frame} = api.match, out = []
      if (!level.length) return out
      for (const {id} of players) {
        const now = level[id], own = notes[id]
        out.push({player: id, text: 'LEVEL ' + (now + 1) + ' / ' + ladder.length, x: 50, y: 11, size: 'large', color: '#ffcf72'})
        out.push({player: id, text: now === last ? 'Get a knife kill to win' : 'Next: ' + title(ladder[now + 1]), x: 50, y: 15, size: 'small'})
        if (own && frame < own.until) out.push({player: id, text: own.text, x: 50, y: 31, color: own.color})
      }
      if (banner && frame < banner.until) out.push({text: banner.text, x: 50, y: 27, color: '#ff8a70'})
      ranking().slice(0, 3).forEach(({id}, k) =>
        out.push({text: (k + 1) + '.  {' + id + '}  ·  ' + (level[id] + 1), x: 3, y: 42 + 3.5 * k, align: 'left', size: 'small'}))
      return out
    }
  }
}
