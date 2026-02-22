declare module '@freesewing/florence' {
  export class Florence {
    constructor(settings: { measurements: Record<string, number>; paperless?: boolean })
    draft(): { render: () => string }
  }
}
