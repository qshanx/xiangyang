import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
export class ParentNotificationFeedQueryDto { @IsOptional() @IsString() @MinLength(1) @MaxLength(1000) cursor?: string }
