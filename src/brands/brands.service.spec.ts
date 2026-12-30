import { NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import type { UploadService } from 'src/upload/upload.service';
import { BrandsService } from './brands.service';
import type { Brand } from './entities/brand.entity';

describe('BrandsService.setLogo', () => {
  const setup = (brand: Partial<Brand> | null) => {
    const uploadFile = jest.fn((file: Express.Multer.File) =>
      Promise.resolve(`/uploads/x-${file.originalname}`),
    );
    const repo = {
      findOneBy: () => Promise.resolve(brand),
      save: (b: Brand) => Promise.resolve(b),
    };
    const service = new BrandsService(
      repo as unknown as Repository<Brand>,
      { uploadFile } as UploadService,
    );
    return { service, uploadFile };
  };
  const file = { originalname: 'evil.html', mimetype: 'image/png' } as Express.Multer.File;

  it('đặt đuôi file theo loại ảnh, không theo tên file gửi lên', async () => {
    const { service } = setup({ id: 1, logoUrl: null });
    expect((await service.setLogo(1, file, 9)).logoUrl).toBe('/uploads/x-logo.png');
  });

  it('gỡ logo → null', async () => {
    const { service, uploadFile } = setup({ id: 1, logoUrl: '/uploads/khong-co-that.png' });
    expect((await service.setLogo(1, null, 9)).logoUrl).toBeNull();
    expect(uploadFile).not.toHaveBeenCalled();
  });

  it('thương hiệu không tồn tại → 404, không lưu ảnh', async () => {
    const { service, uploadFile } = setup(null);
    await expect(service.setLogo(1, file, 9)).rejects.toThrow(NotFoundException);
    expect(uploadFile).not.toHaveBeenCalled();
  });
});
