const puppeteer = require('puppeteer')
const fs = require('fs')

const getFormattedTimestamp = () => {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')

  const h = pad(now.getHours())
  const m = pad(now.getMinutes())
  const s = pad(now.getSeconds())
  const d = pad(now.getDate())
  const mo = pad(now.getMonth() + 1)
  const y = now.getFullYear()

  return `${h}h${m}m${s}s_${d}_${mo}_${y}`
}

const runScrapper = async (url) => {
  const browser = await puppeteer.launch({
    headless: false,
    protocolTimeout: 600000
  })
  const page = await browser.newPage()

  await page.setViewport({
    width: 990,
    height: 933
  })

  await page.goto(url, {
    waitUntil: 'networkidle2'
  })

  try {
    await page.waitForSelector('#onetrust-reject-all-handler', {
      timeout: 3000
    })
    await page.click('#onetrust-reject-all-handler')
    console.log('✅ Clickeado btn para saltar modal de cookies 🍪 en inglés 🇬🇧')
  } catch (error) {
    console.log('❌ No hay modal de cookies 🍪 en inglés 🇬🇧')
  }

  try {
    await page.waitForSelector('button[aria-label="Consentir"]', {
      timeout: 3000
    })
    await page.click('button[aria-label="Consentir"]')
    console.log(
      '✅ Clickeado btn para saltar modal de cookies 🍪 en español 🇪🇸'
    )
  } catch (error) {
    console.log('❌ No hay modal de cookies 🍪 en español 🇪🇸')
  }

  const PLAYERS = []

  const repeat = async (page, PLAYERS) => {
    await page.waitForSelector('table.Crom_table__p1iZz')

    const allPlayers = await page.$$eval(
      'table.Crom_table__p1iZz tbody tr',
      (rows) =>
        rows.map((row) => {
          const cols = row.querySelectorAll('td')
          const nameLink = row.querySelector('td a')
          return {
            profileUrl: nameLink?.href,
            name: cols[1]?.innerText.trim(),
            age: cols[3]?.innerText.trim(),
            gamesPlayed: cols[4]?.innerText.trim(),
            min: cols[7]?.innerText.trim(),
            pts: cols[8]?.innerText.trim(),
            fieldGoalsPerc: cols[11]?.innerText.trim(),
            threePointsPerc: cols[14]?.innerText.trim(),
            oreb: cols[18]?.innerText.trim(),
            dreb: cols[19]?.innerText.trim(),
            reb: cols[20]?.innerText.trim(),
            ast: cols[21]?.innerText.trim(),
            tov: cols[22]?.innerText.trim(),
            stl: cols[23]?.innerText.trim(),
            blk: cols[24]?.innerText.trim(),
            fouls: cols[25]?.innerText.trim(),
            plusMinus: cols[29]?.innerText.trim()
          }
        })
    )

    for (const player of allPlayers) {
      const playerData = {
        ...player,
        image: null,
        team: null,
        position: null,
        height: null,
        country: null
      }

      if (player.profileUrl) {
        const profilePage = await browser.newPage()
        try {
          await profilePage.goto(player.profileUrl, {
            waitUntil: 'domcontentloaded',
            timeout: 15000
          })

          await profilePage.waitForSelector('img.PlayerImage_image__wH_YX', {
            timeout: 10000
          })

          playerData.image = await profilePage.$eval(
            'img.PlayerImage_image__wH_YX',
            (img) => img.src
          )

          const teamPositionText = await profilePage.$eval(
            'p.PlayerSummary_mainInnerInfo__jv3LO',
            (el) => el.textContent.trim()
          )

          const parts = teamPositionText.split('|').map((part) => part.trim())
          playerData.team = parts[0] || null
          playerData.position = parts[2] || null

          const playerDetails = await profilePage.$$eval(
            'div.PlayerSummary_flexTop__g8SVG div.PlayerSummary_playerInfo__om2G4',
            (nodes) => {
              return {
                height:
                  nodes[0]
                    ?.querySelector('p.PlayerSummary_playerInfoValue__JS8_v')
                    ?.textContent.trim() || null,
                country:
                  nodes[2]
                    ?.querySelector('p.PlayerSummary_playerInfoValue__JS8_v')
                    ?.textContent.trim() || null
              }
            }
          )
          // console.log('☢️❗️ playerDetails: ', playerDetails)

          playerData.height = playerDetails.height
          playerData.country = playerDetails.country
        } catch (error) {
          console.log(`No se pudo acceder a los datos de ${player.name} ❌`)
        }

        await profilePage.close()
      }

      PLAYERS.push(playerData)
      console.log(`🏀 ${player.name} agregado ✅`)
      // console.log(playerData)
    }

    const nextBtn = await page.$('button[title="Next Page Button"]')

    if (nextBtn) {
      const isDisabled = await page.evaluate((btn) => btn.disabled, nextBtn)

      if (!isDisabled) {
        console.log('➡️ Pasando a la siguiente página...')
        const previousFirstPlayerName = await page.$eval(
          'table.Crom_table__p1iZz tbody tr td:nth-child(2)',
          (el) => el.textContent.trim()
        )

        await nextBtn.click()
        await new Promise((res) => setTimeout(res, 2000))
        //! ⬆️ PORQUE NO ME COGE await page.waitForTimeout(2000) ni puppeteer.waitForTimeout(2000)
        await page.waitForFunction((name) => {
          const newName = document.querySelector(
            'table.Crom_table__p1iZz tbody tr td:nth-child(2)'
          )
          return newName && newName.textContent.trim() !== name
        }, previousFirstPlayerName)
        await repeat(page, PLAYERS)
      } else {
        console.log('Última página alcanzada. Scraping finalizado ✅')
      }
    }
  }

  await repeat(page, PLAYERS)

  if (fs.existsSync('playersData.json')) {
    const timestamp = getFormattedTimestamp()
    fs.renameSync('playersData.json', `playersData_backup_${timestamp}.json`)
    console.log('📁 Se creó una copia de seguridad del archivo anterior ✅')
  }
  fs.writeFileSync('playersData.json', JSON.stringify(PLAYERS, null, 2))

  await browser.close()
  console.log(
    `🗂️ Total jugadores: ${PLAYERS.length}. Scrapping completado. Archivo guardado en playersData.json ✅`
  )
}

runScrapper(
  'https://www.nba.com/stats/players/traditional?SeasonType=Regular+Season'
)
