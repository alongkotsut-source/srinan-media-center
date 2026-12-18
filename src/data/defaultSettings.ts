import type { EquipmentCategoryConfig, QuickPreset, SystemSettings } from '../types';
import { FALLBACK_QUICK_PRESETS } from '../utils/workflow';

export const DEFAULT_EQUIPMENT_CATEGORIES: EquipmentCategoryConfig[] = [
  { id: 'cat-camera', name: 'กล้องถ่ายภาพและวิดีโอ', headUnit: 'media_head' },
  { id: 'cat-computer', name: 'แท็บเล็ตและคอมพิวเตอร์', headUnit: 'media_head' },
  { id: 'cat-rig', name: 'อุปกรณ์เสริมถ่ายทำ', headUnit: 'media_head' },
  { id: 'cat-audio', name: 'อุปกรณ์บันทึกเสียง', headUnit: 'av_head' },
  { id: 'cat-lighting', name: 'อุปกรณ์จัดแสง', headUnit: 'av_head' },
  { id: 'cat-projector', name: 'เครื่องฉายและจอภาพ', headUnit: 'av_head' },
];

export const DEFAULT_QUICK_PRESETS: QuickPreset[] = FALLBACK_QUICK_PRESETS;

/**
 * Clean production default settings for โรงเรียนสตรีศรีน่าน.
 * Contains zero demo accounts, zero demo names, and zero sample/mock records.
 */
export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  schoolName: 'โรงเรียนสตรีศรีน่าน',
  centerName: 'ศูนย์พัฒนาสื่อ นวัตกรรม เทคโนโลยีทางการศึกษาและแหล่งเรียนรู้',
  logoDataUrl: '',
  landingHeroImageUrl: '',
  activeAcademicYear: '2569',
  academicYears: ['2569'],
  equipmentCategories: DEFAULT_EQUIPMENT_CATEGORIES,
  quickPresets: DEFAULT_QUICK_PRESETS,
  workingHoursStart: '08:00',
  workingHoursEnd: '16:30',
  afterHoursWarningText:
    'ช่วงวัน-เวลาที่เลือกอยู่นอกเวลาทำการ ควรพูดคุยปรึกษากับเจ้าหน้าที่หรือหัวหน้างานก่อนดำเนินการ',
  equipmentTermsText:
    'ข้าพเจ้าขอรับรองว่าจะดูแลรักษาอุปกรณ์ที่ยืมให้อยู่ในสภาพเรียบร้อยสมบูรณ์ ใช้งานตามวัตถุประสงค์ที่ระบุไว้ และส่งคืนตรงตามกำหนดเวลา หากอุปกรณ์เกิดความชำรุดเสียหายหรือสูญหายอันเนื่องมาจากความประมาทเลินเล่อ ข้าพเจ้ายินดีรับผิดชอบชดใช้หรือซ่อมแซมให้อยู่ในสภาพเดิมตามระเบียบของโรงเรียนสตรีศรีน่าน',
  studioNoticeText:
    'ข้อปฏิบัติการใช้ห้องสตูดิโอ: กรุณาปิดระบบไฟส่องสว่าง เครื่องปรับอากาศ และจัดเก็บอุปกรณ์ประกอบฉาก โต๊ะ เก้าอี้ รวมถึงสายสัญญาณทุกชนิดคืนสู่สภาพเดิมทุกครั้งหลังเสร็จสิ้นการใช้งาน หากพบอุปกรณ์ขัดข้องกรุณาแจ้งเจ้าหน้าที่สื่อและโสตฯ ทันที',
  staffOfficerName: '',
  staffOfficerTitle: 'เจ้าหน้าที่สื่อและโสตทัศนศึกษา',
  mediaHeadName: '',
  mediaHeadTitle: 'หัวหน้างานศูนย์พัฒนาสื่อ นวัตกรรมฯ',
  avHeadName: '',
  avHeadTitle: 'หัวหน้างานโสตทัศนศึกษา',
};
