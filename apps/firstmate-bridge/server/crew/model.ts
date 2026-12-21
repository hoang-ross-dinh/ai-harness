// The crew model, from the shared records package (packages/firstmate-records). Pure, no I/O.
// The Bridge takes the package defaults: a remote deck is built from its mirror and the payload carries at most MESSAGE_CAP messages.
export { buildCrew, MESSAGE_CAP, shortName } from './records/record-crew.js'
