// Existing adjudications without a review field keep their historical accepted state.
export function proposalReviewStatus(acceptance) {
  return acceptance ? acceptance.review?.status || 'approved' : null;
}
export function pendingProposalReview(sale) {
  return sale?.portalAcceptance?.review?.status === 'pending';
}
