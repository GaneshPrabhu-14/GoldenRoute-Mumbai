// Keep dashboard deep links usable on Express and static hosts.
import { mkdir, copyFile } from 'node:fs/promises'
for (const path of ['dispatch', 'hospital', 'ambulance', 'family', 'portal', 'login']) {
  await mkdir('dist/' + path, { recursive: true })
  await copyFile('dist/index.html', 'dist/' + path + '/index.html')
}
