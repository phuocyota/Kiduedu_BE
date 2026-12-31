/** Các trường mọi bảng đều có. */
export class BaseDto {
  id: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: number | null;
  updatedBy: number | null;
}
