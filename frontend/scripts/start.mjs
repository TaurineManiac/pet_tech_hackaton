import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { delimiter, join } from 'node:path'

const cwd = fileURLToPath(new URL('../../backend/', import.meta.url))
const windows = process.platform === 'win32'
const env = { ...process.env }
if (process.platform === 'darwin' && !env.JAVA_HOME) {
  const home = ['/opt/homebrew', '/usr/local']
    .flatMap((prefix) =>
      ['openjdk@21', 'openjdk'].map((pkg) => join(prefix, 'opt', pkg, 'libexec/openjdk.jdk/Contents/Home')),
    )
    .find((dir) => existsSync(join(dir, 'bin/java')))
  if (home) env.JAVA_HOME = home
}
if (env.JAVA_HOME) env.PATH = join(env.JAVA_HOME, 'bin') + delimiter + env.PATH

function run(command, args, shell = false) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit', shell })
  if (result.error) console.error(result.error.message)
  if (result.status !== 0) process.exit(result.status ?? 1)
}
run(windows ? 'mvnw.cmd' : './mvnw', ['-B', '-ntp', '-Pweb', '-DskipTests', 'clean', 'package'], windows)
if (process.argv.includes('--package-only')) {
  console.log('pet my pet · backend/target/lapa-api.jar')
  process.exit(0)
}
console.log('pet my pet · http://127.0.0.1:' + (env.PORT || 8080))
run('java', ['-jar', 'target/lapa-api.jar'])
