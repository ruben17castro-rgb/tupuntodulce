export const readProductImages = (primary, additional) =>
    [primary, ...(Array.isArray(additional) ? additional : [])]
        .filter(image => typeof image === 'string' && image);

export const additionalProductImages = (images) =>
    Array.isArray(images) ? images.slice(1).filter(image => typeof image === 'string' && image) : [];
