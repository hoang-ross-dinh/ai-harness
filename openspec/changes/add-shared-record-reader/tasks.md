## 1. Package

- [x] 1.1 Map the duplication of the two screens (design.md).
- [x] 1.2 Check whether code outside the plugin folder can load at run time, and choose generated copies.
- [x] 1.3 Add `packages/firstmate-records` with the types, parsers, reader and crew model, and options with Bridge defaults.
- [x] 1.4 Add `scripts/sync.sh` with a write mode and a `--check` mode.
- [x] 1.5 Test the parsers, the reader, the crew options, the source guard and the sync script.

## 2. Screens

- [x] 2.1 Switch the Bridge to `server/crew/records/`, and add its drift test.
- [x] 2.2 Switch the Quarterdeck to `hooks/model/record-*.ts` and `hooks/data/record-reader.ts` through adapters, and run the drift check in `npm test`.
- [x] 2.3 Bump the Quarterdeck to 0.3.6 and update both READMEs.

## 3. Checks

- [x] 3.1 Bridge `yarn build` and `yarn test` pass.
- [x] 3.2 Quarterdeck plugin tests have the same results as before the change, and the layer test, `claude plugin validate .` and the type gate pass.
- [x] 3.3 Archive `smooth-crew-flight` as superseded.
- [ ] 3.4 Archive this change when it lands.
