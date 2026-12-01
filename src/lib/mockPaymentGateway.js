export class MockPaymentGateway {
  async charge(options = {}) {
    if (options.decline === true
      || options.outcome === 'declined'
      || options.decision === 'decline') {
      return { success: false };
    }
    return { success: true };
  }
}

export async function charge(options = {}) {
  return new MockPaymentGateway().charge(options);
}

export default MockPaymentGateway;
