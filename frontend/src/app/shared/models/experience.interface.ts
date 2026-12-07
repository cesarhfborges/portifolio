export interface Experience {
  id: string;
  duration: {
    from: Date;
    to?: Date;
  }
  title: string;
  company: string;
}
