// The original exercises and their recorded hashes remain unchanged.
import kit from '../../test-kit/fixtures/catalogue.json'
import wb from './wattlebend/checks.json'

export const wattlebend = {
  id: wb.id,
  name: 'Wattlebend',
  objective: 'Compare a 118-lot design with a second park, then test the survey limit.',
  publicReferences: [] as string[],
  source: 'WB07.gpkg',
  background: 'wattlebend.jpg',
  information: 'checks.json',
}
export const catalogue = { ...kit, cases: [kit.cases[0], wattlebend, ...kit.cases.slice(1)] }
export const dataPath = (item: typeof wattlebend) =>
  item.id === wb.id ? 'packages/training/wattlebend/' + wb.source : 'test-kit/fixtures/' + item.source
export const extractPath = (id: string) =>
  id === wb.id ? 'packages/training/wattlebend/extract.txt' : 'test-kit/fixtures/' + id + '/extract.txt'
export const fixtureDate = (id: string) => (id === wb.id ? wb.sourceDate : kit.fixtureDate)
