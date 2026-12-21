export type UpdateDocumentPayload = {
  shouldUpdateNodes?: boolean
  updateRemote?: boolean
  checkForChanges?: boolean
  // False when the tokens came from a pull or an example. Nobody is then named as having edited them.
  isEdit?: boolean
};
