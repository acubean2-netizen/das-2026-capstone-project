export class MockPaymentGateway {
  async charge(options = {}) {
    if (options.decline === true
      || options.outcome === 'declined'
      || options.decision === 'decline') {
      return { success: false };
    }
    return { success: true };
  }

  async refund(options = {}) {
    const amountCents = typeof options === 'number'
      ? options
      : options.amountCents;
    if (amountCents !== undefined
      && (!Number.isInteger(amountCents) || amountCents < 0)) {
      return { success: false };
    }
    return { success: true, amountCents: amountCents ?? 0 };
  }
}

export async function charge(options = {}) {
  return new MockPaymentGateway().charge(options);
}

export async function refund(options = {}) {
  return new MockPaymentGateway().refund(options);
}

export default MockPaymentGateway;
