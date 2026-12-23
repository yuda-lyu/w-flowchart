// 重產 test/golden/engineCalls.json(只在交給引擎之資料刻意改變時; 須逐項審查差異)
//   用法: node test/tools/genEngineCalls.mjs
import fs from 'fs'
import { cdn, installCdn } from './cdn.mjs'
import { captureCalls, OUTPUTS } from './engineCalls.mjs'
import { FIXTURES } from './engineFixtures.mjs'

installCdn()
await cdn.ensure()

const golden = {}
for (const [mode, outputs] of Object.entries(OUTPUTS)) {
    for (const [name, input] of Object.entries(FIXTURES)) {
        for (const output of outputs) {
            const { args } = await captureCalls(input, mode, output)
            golden[`${mode} ${name} ${output}`] = JSON.parse(JSON.stringify(args))
        }
    }
}
fs.mkdirSync('./test/golden', { recursive: true })
fs.writeFileSync('./test/golden/engineCalls.json', JSON.stringify(golden, null, 1) + '\n')
console.log(`寫出 ${Object.keys(golden).length} 組`)
process.exit(0)
