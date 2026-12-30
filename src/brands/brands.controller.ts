import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { PermissionGuard } from 'src/auth/permission.guard';
import { Permissions } from 'src/auth/permissions.decorator';
import type { AuthRequest } from 'src/common/auth/auth-request';
import { actorId } from 'src/common/auth/ownership';
import { BrandsService, LOGO_EXTENSIONS } from './brands.service';
import { CreateBrandDto, ListBrandsQueryDto, UpdateBrandDto } from './dto/brand.dto';

/** Thương hiệu. Đọc công khai (bộ lọc cửa hàng); ghi cần product.attribute.manage như tag. */
@Controller('brands')
export class BrandsController {
  constructor(private readonly service: BrandsService) {}

  @Get()
  list(@Query() query: ListBrandsQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('product.attribute.manage')
  create(@Body() body: CreateBrandDto, @Req() req: AuthRequest) {
    return this.service.create(body.name, actorId(req.user));
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('product.attribute.manage')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateBrandDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.update(id, body, actorId(req.user));
  }

  /** multipart/form-data; ảnh PNG/JPG/WebP ở field "logo", tối đa 2MB. Thay logo cũ nếu có. */
  @Post(':id/logo')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('product.attribute.manage')
  @UseInterceptors(
    FileInterceptor('logo', {
      limits: { fileSize: 2 * 1024 * 1024 },
      fileFilter: (_req, file, cb) =>
        file.mimetype in LOGO_EXTENSIONS
          ? cb(null, true)
          : cb(new BadRequestException('Logo phải là ảnh PNG, JPG hoặc WebP'), false),
    }),
  )
  uploadLogo(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthRequest,
    @UploadedFile() logo?: Express.Multer.File,
  ) {
    if (!logo) throw new BadRequestException('Vui lòng chọn ảnh logo');
    return this.service.setLogo(id, logo, actorId(req.user));
  }

  @Delete(':id/logo')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('product.attribute.manage')
  removeLogo(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest) {
    return this.service.setLogo(id, null, actorId(req.user));
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('product.attribute.manage')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
