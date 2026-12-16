import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  Briefcase,
  Compass,
  Smartphone,
  ShieldCheck,
  Printer,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  MapPin,
  Camera,
  FileSpreadsheet,
  AlertTriangle,
  Users,
  Upload,
  Maximize2,
  X,
  Lightbulb,
} from "lucide-react";

type GuideRole = "executive" | "analyst" | "officer" | "admin";

interface GuideStep {
  step: number;
  title: string;
  desc: string;
  bullets: string[];
  tip?: string;
  image?: string;
  imageCaption?: string;
  isMobileShot?: boolean;
  actionTo?: string;
  actionLabel?: string;
}

const ROLE_TABS: Array<{
  id: GuideRole;
  label: string;
  shortDesc: string;
  icon: typeof Briefcase;
  accent: string;
}> = [
  {
    id: "executive",
    label: "ผู้บริหาร",
    shortDesc: "ดูภาพรวม พิมพ์รายงาน 1 หน้า และติดตามงบประมาณ",
    icon: Briefcase,
    accent: "from-navy-900 to-navy-800",
  },
  {
    id: "analyst",
    label: "นักวิเคราะห์ / ผู้ใช้ทั่วไป",
    shortDesc: "วิเคราะห์แผนที่ GIS ค้นหา และส่งออก Excel/CSV",
    icon: Compass,
    accent: "from-hydro-600 to-cyan-600",
  },
  {
    id: "officer",
    label: "เจ้าหน้าที่ภาคสนาม",
    shortDesc: "เก็บข้อมูลบนมือถือ ปักหมุด GPS และแนบภาพถ่าย",
    icon: Smartphone,
    accent: "from-emerald-600 to-teal-600",
  },
  {
    id: "admin",
    label: "ผู้ดูแลระบบ",
    shortDesc: "ตรวจอนุมัติข้อมูล นำเข้า Excel และคุมคุณภาพพิกัด",
    icon: ShieldCheck,
    accent: "from-indigo-600 to-violet-600",
  },
];

const GUIDE_CONTENT: Record<
  GuideRole,
  {
    audience: string;
    goal: string;
    steps: GuideStep[];
  }
> = {
  executive: {
    audience: "ผู้ว่าราชการจังหวัด • นายอำเภอ • นายก อบต. / เทศบาล • ผู้บริหารโครงการ",
    goal: "ดูสถานะแหล่งน้ำและงบประมาณภาพรวมใน 1 นาที เปรียบเทียบรายตำบล และพิมพ์รายงานสรุปเข้าที่ประชุมได้ทันที",
    steps: [
      {
        step: 1,
        title: "ดูภาพรวมแหล่งน้ำและกรองพื้นที่ที่สนใจ",
        desc: "หน้าแรกแสดงตัวเลขสำคัญ 4 ด้าน (จำนวนแหล่งน้ำ ปริมาตรกักเก็บ จุดปัญหา และธนาคารโครงการ) พร้อมแผนที่และกราฟที่เชื่อมโยงกันทั้งหมด",
        bullets: [
          "เลือก จังหวัด → อำเภอ → ตำบล หรือ ประเภทแหล่งน้ำ ที่แถบตัวกรองด้านบน ข้อมูลทุกส่วนจะอัปเดตพร้อมกันทันที",
          "คลิกที่วงกลมกลุ่มแหล่งน้ำรายตำบลบนแผนที่ 1 ครั้ง ระบบจะซูมเข้าสู่ขอบเขตตำบลและแยกหมุดแหล่งน้ำทั้งหมดให้โดยอัตโนมัติ",
          "คลิกที่หมุดแหล่งน้ำใดก็ได้เพื่อเปิดแถบรายละเอียดด้านข้าง พร้อมดูภาพถ่ายจริงจากภาคสนามและพิกัด Google Maps",
        ],
        tip: "สามารถคลิกแท่งกราฟประเภทแหล่งน้ำเพื่อกรองดูเฉพาะประเภทที่สนใจได้ทันที และกดปุ่ม 'ซูมออกภาพรวม' เพื่อกลับมามุมมองทั้งภาค",
        image: "/guide-assets/dashboard.png",
        imageCaption: "หน้าภาพรวมแหล่งน้ำ (/) แสดงตัวชี้วัดหลัก แผนที่กลุ่มรายตำบล และกราฟวิเคราะห์",
        actionTo: "/",
        actionLabel: "ไปที่หน้าภาพรวมแหล่งน้ำ",
      },
      {
        step: 2,
        title: "เปรียบเทียบรายตำบล และพิมพ์รายงานสรุป 1 หน้า (PDF)",
        desc: "หน้าข้อมูลรายตำบลรวบรวมข้อมูลทุกตำบลในรูปแบบตารางจัดอันดับ พร้อมหน้ารายงานสรุปเฉพาะตำบลที่ออกแบบมาเพื่อการพิมพ์เข้าที่ประชุม",
        bullets: [
          "เปิดเมนู 'ข้อมูลรายตำบล' เพื่อเปรียบเทียบจำนวนแหล่งน้ำ ความจุกักเก็บ จุดปัญหา และงบโครงการของแต่ละตำบล",
          "คลิกปุ่ม 'รายงาน →' ที่ตำบลใดก็ได้ เพื่อเปิดหน้ารายงานสรุปรายตำบล (Fact Sheet)",
          "กดปุ่ม 'พิมพ์รายงาน / PDF' มุมขวาบน ระบบจะจัดหน้ากระดาษให้เรียบร้อยพร้อมตารางรายหมู่บ้านและแผนที่ประกอบ",
        ],
        tip: "ในการบันทึกเป็นไฟล์ PDF ให้เลือกเครื่องพิมพ์เป็น 'Save as PDF' (บันทึกเป็น PDF) ในหน้าต่างพิมพ์ของเบราว์เซอร์",
        image: "/guide-assets/tambon-factsheet.png",
        imageCaption: "หน้ารายงานสรุปรายตำบล (Fact Sheet) พร้อมตารางข้อมูลรายหมู่บ้านและปุ่มพิมพ์ PDF",
        actionTo: "/tambon",
        actionLabel: "ไปที่หน้าข้อมูลรายตำบล",
      },
      {
        step: 3,
        title: "ติดตามธนาคารโครงการและงบประมาณ 5 ยุทธศาสตร์",
        desc: "ตรวจสอบแผนงาน/โครงการบริหารจัดการน้ำ แยกตามยุทธศาสตร์ 5 ด้าน ปีงบประมาณ และหน่วยงานรับผิดชอบ",
        bullets: [
          "สลับมุมมองกราฟระหว่าง 'จำนวนโครงการ' และ 'งบประมาณ (ล้านบาท)' ได้ด้วยปุ่มมุมขวาของกราฟ",
          "คลิกแท่งกราฟยุทธศาสตร์หรือปีงบประมาณเพื่อกรองรายการโครงการและแผนที่ด้านล่าง",
          "กดปุ่ม 'ส่งออก Excel' หรือ 'CSV' เพื่อนำตารางโครงการไปประกอบเอกสารเสนอของบประมาณ",
        ],
        image: "/guide-assets/project-bank.png",
        imageCaption: "หน้าธนาคารโครงการ (/water-management) แสดงแผนงบประมาณ 5 ยุทธศาสตร์และแผนที่โครงการ",
        actionTo: "/water-management",
        actionLabel: "ไปที่หน้าธนาคารโครงการ",
      },
    ],
  },

  analyst: {
    audience: "นักวิเคราะห์นโยบายและแผน • นักวิจัย • เจ้าหน้าที่วิชาการ • ประชาชนทั่วไป",
    goal: "สำรวจข้อมูลเชิงพื้นที่แบบหลายชั้นข้อมูล (GIS) เปรียบเทียบความหนาแน่นรายตำบล และส่งออกข้อมูลไปวิเคราะห์ต่อ",
    steps: [
      {
        step: 1,
        title: "สำรวจแผนที่ GIS เต็มจอและซ้อนทับชั้นข้อมูล",
        desc: "หน้าแผนที่ GIS ออกแบบให้เห็นพื้นที่เต็มหน้าจอ รองรับการเปิด-ปิดชั้นข้อมูลหลายประเภทพร้อมกัน",
        bullets: [
          "เปิดแผงชั้นข้อมูลด้านซ้าย (บนมือถือแตะปุ่ม 'ชั้นข้อมูล' มุมซ้ายบน) เพื่อเลือกเปิด-ปิด: แหล่งน้ำทั้งหมด, จุดปัญหาด้านน้ำ (CK002), และ ธนาคารโครงการ",
          "สลับแผนที่ฐานระหว่าง 'ดาวเทียม' (เห็นสภาพภูมิประเทศและแหล่งน้ำจริง) และ 'แผนที่ถนน' (เห็นชื่อถนนและชุมชนชัดเจน)",
          "คลิกหมุดแหล่งน้ำ จุดปัญหา หรือโครงการ เพื่อเปิดรายละเอียดเชิงลึกได้ทันทีโดยไม่ต้องเปลี่ยนหน้า",
        ],
        image: "/guide-assets/map-explorer.png",
        imageCaption: "หน้าแผนที่ GIS เต็มจอ (/map) พร้อมชั้นข้อมูลและแถบสีระดับตำบล",
        actionTo: "/map",
        actionLabel: "เปิดแผนที่ GIS เต็มจอ",
      },
      {
        step: 2,
        title: "วิเคราะห์ความหนาแน่นด้วยแผนที่สีรายตำบล (Choropleth)",
        desc: "เลือกโหมดสีขอบเขตตำบลในแถบด้านซ้ายของหน้าแผนที่ GIS เพื่อดูภาพรวมเชิงพื้นที่ได้อย่างรวดเร็ว",
        bullets: [
          "ปริมาตรกักเก็บน้ำรวม (ลบ.ม.) — เห็นตำบลที่มีศักยภาพกักเก็บน้ำสูงหรือต่ำ",
          "ความหนาแน่นจุดปัญหาด้านน้ำ — เห็นตำบลที่มีจุดปัญหาน้ำท่วม/น้ำแล้ง/น้ำอุปโภคบริโภคหนาแน่น",
          "งบประมาณธนาคารโครงการ — เปรียบเทียบการกระจายตัวของแผนงบประมาณรายตำบล",
        ],
        tip: "สามารถคลิกที่พื้นที่ตำบลหรือกลุ่มหมุดเพื่อซูมลงไปดูรายละเอียดเฉพาะตำบลนั้นได้ทันที",
      },
      {
        step: 3,
        title: "ค้นหา ส่งออกข้อมูล (Excel / CSV) และแชร์ลิงก์พื้นที่",
        desc: "ตารางข้อมูลในหน้าภาพรวมและหน้าธนาคารโครงการรองรับการค้นหา เรียงลำดับ และส่งออกไฟล์ตามเงื่อนไขที่กรองไว้",
        bullets: [
          "พิมพ์ชื่อแหล่งน้ำ หมู่บ้าน ตำบล หรือชื่อโครงการในช่องค้นหา ระบบจะกรองรายการให้ทันที",
          "กดปุ่ม 'ส่งออก Excel (.xlsx)' หรือ 'CSV' เพื่อดาวน์โหลดเฉพาะรายการที่กรองอยู่ (รองรับภาษาไทยครบถ้วน)",
          "เมื่อเลือกตัวกรองจังหวัด/อำเภอ/ตำบล URL บนแถบที่อยู่จะอัปเดตอัตโนมัติ สามารถคัดลอกลิงก์ส่งต่อทาง LINE หรืออีเมลให้ทีมงานเปิดดูมุมมองเดียวกันได้ทันที",
        ],
        actionTo: "/",
        actionLabel: "ไปที่ตารางทะเบียนแหล่งน้ำ",
      },
    ],
  },

  officer: {
    audience: "เจ้าหน้าที่เก็บข้อมูลภาคสนามประจำตำบล • จนท. อบต. / เทศบาล",
    goal: "บันทึกข้อมูลแหล่งน้ำ จุดปัญหา และโครงการจากหน้างานด้วยมือถือ ภายในไม่กี่ขั้นตอน ไม่ต้องกรอกซ้ำซ้อนหลายแอป",
    steps: [
      {
        step: 1,
        title: "เข้าสู่ระบบเก็บข้อมูลภาคสนาม (/field)",
        desc: "เปิดหน้า 'เก็บข้อมูลภาคสนาม' บนเบราว์เซอร์มือถือ แล้วเข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่านที่ผู้ดูแลระบบออกให้ประจำตำบล",
        bullets: [
          "บัญชีเจ้าหน้าที่แต่ละคนจะถูกผูกไว้กับตำบลที่รับผิดชอบโดยอัตโนมัติ ไม่ต้องเลือกจังหวัด/อำเภอ/ตำบลซ้ำทุกครั้ง",
          "สามารถกดปุ่ม 'ติดตั้งแอปลงหน้าจอมือถือ' เพื่อสร้างไอคอน 'แผนน้ำภาคสนาม' ไว้บนหน้าจอหลัก เปิดใช้งานแบบเต็มจอได้ทันทีโดยไม่ต้องจำชื่อเว็บไซต์",
          "ข้อมูลที่ส่งเข้ามาจะเห็นเฉพาะรายการในตำบลของตนเอง เพื่อความปลอดภัยและความเป็นระเบียบของข้อมูล",
          "หากยังไม่มีบัญชีหรือลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบส่วนกลาง",
        ],
        image: "/guide-assets/field-mobile.png",
        imageCaption: "หน้าจอเข้าสู่ระบบเก็บข้อมูลภาคสนามบนมือถือ (/field)",
        isMobileShot: true,
        actionTo: "/field",
        actionLabel: "เปิดหน้าเก็บข้อมูลภาคสนาม",
      },
      {
        step: 2,
        title: "บันทึกข้อมูลหน้างาน 4 ขั้นตอนง่าย ๆ",
        desc: "กดปุ่ม '+ เก็บข้อมูลใหม่' แล้วกรอกข้อมูลตามลำดับบนหน้าจอมือถือ",
        bullets: [
          "ขั้นตอนที่ 1 — เลือกประเภทข้อมูล: แหล่งน้ำ, จุดปัญหาด้านน้ำ, หรือ ธนาคารโครงการ",
          "ขั้นตอนที่ 2 — ปักหมุดพิกัด GPS: กดปุ่ม 'ใช้ตำแหน่งปัจจุบัน' หรือแตะ/ลากหมุดบนแผนที่ขอบเขตตำบลได้โดยตรง (ช่วยป้องกันพิกัดหลุดนอกเขตตำบล)",
          "ขั้นตอนที่ 3 — ถ่ายภาพ / แนบภาพ: ถ่ายจากกล้องมือถือหรือเลือกจากคลังภาพ ระบบจะย่อขนาดภาพให้อัตโนมัติเพื่อประหยัดอินเทอร์เน็ต",
          "ขั้นตอนที่ 4 — กรอกรายละเอียด (ชื่อแหล่งน้ำ หมู่บ้าน ขนาด กว้าง×ยาว×ลึก ฯลฯ) แล้วกด 'ส่งข้อมูลเพื่อตรวจสอบ'",
        ],
        tip: "กรณีปักหมุดด้วยแผนที่ ให้สลับเป็นมุมมอง 'ดาวเทียม' จะเห็นสระน้ำ ฝาย หรือคลองจริงได้ชัดเจน ทำให้ปักหมุดได้แม่นยำแม้ยืนอยู่ห่างจากขอบบ่อ",
      },
      {
        step: 3,
        title: "ติดตามสถานะและแก้ไขรายการที่ถูกส่งกลับ",
        desc: "หลังส่งข้อมูลแล้ว รายการจะเข้าสู่คิวรอผู้ดูแลระบบตรวจสอบก่อนเผยแพร่ขึ้นหน้าแดชบอร์ดหลัก",
        bullets: [
          "สถานะ 'รอตรวจสอบ' (สีเหลือง) — ส่งเข้าระบบเรียบร้อยแล้ว รอผู้ดูแลระบบตรวจอนุมัติ",
          "สถานะ 'ส่งกลับแก้ไข' (สีแดง) — ผู้ดูแลระบบแจ้งเหตุผลที่ต้องแก้ไข (เช่น ภาพไม่ชัด หรือพิกัดไม่ตรง) ให้กดปุ่ม 'แก้ไขและส่งใหม่' เพื่อปรับแก้แล้วส่งอีกครั้ง",
          "สถานะ 'อนุมัติแล้ว' (สีเขียว) — ข้อมูลถูกเผยแพร่ขึ้นแผนที่และรายงานสาธารณะเรียบร้อยแล้ว",
        ],
      },
    ],
  },

  admin: {
    audience: "ผู้ดูแลระบบส่วนกลาง • ทีมวิจัยและจัดการฐานข้อมูล มข.",
    goal: "ตรวจสอบและอนุมัติข้อมูลภาคสนาม บริหารบัญชีเจ้าหน้าที่ นำเข้าไฟล์ Excel (CK) และควบคุมคุณภาพพิกัด/รูปภาพทั้งระบบ",
    steps: [
      {
        step: 1,
        title: "เข้าสู่ศูนย์จัดการข้อมูล (/admin) และตรวจอนุมัติข้อมูลภาคสนาม",
        desc: "แท็บแรก 'ตรวจสอบข้อมูลภาคสนาม' จะแสดงคิวข้อมูลที่เจ้าหน้าที่ส่งเข้ามา พร้อมตัวเลขแจ้งเตือนจำนวนรายการที่รอตรวจ",
        bullets: [
          "ระบบจะตรวจสอบพิกัดกับขอบเขตตำบล PostGIS ให้อัตโนมัติ และแสดงป้ายยืนยันว่าพิกัด 'อยู่ในเขตตำบล' หรือ 'อยู่นอกเขตตำบล'",
          "หากข้อมูลและภาพถ่ายครบถ้วน กดปุ่ม 'อนุมัติและเผยแพร่' ข้อมูลจะถูกบันทึกเข้าฐานข้อมูลจริงและแสดงบนแผนที่ทันที",
          "หากพบจุดที่ต้องปรับแก้ กด 'ส่งกลับแก้ไข' พร้อมเลือกเหตุผลด่วนหรือพิมพ์หมายเหตุ เพื่อให้เจ้าหน้าที่ภาคสนามแก้ไขแล้วส่งกลับมาใหม่",
        ],
        image: "/guide-assets/admin-portal.png",
        imageCaption: "หน้าศูนย์จัดการข้อมูล (/admin) สำหรับผู้ดูแลระบบ",
        actionTo: "/admin",
        actionLabel: "ไปที่หน้าศูนย์จัดการข้อมูล",
      },
      {
        step: 2,
        title: "จัดการผู้ใช้งานและสิทธิ์เจ้าหน้าที่ประจำตำบล",
        desc: "แท็บ 'ผู้ใช้งานและสิทธิ์' ใช้สำหรับสร้างและดูแลบัญชีของเจ้าหน้าที่ภาคสนามและผู้ดูแลระบบ",
        bullets: [
          "กด '+ เพิ่มผู้ใช้งาน' เลือกบทบาทเป็น 'เจ้าหน้าที่เก็บข้อมูล (OFFICER)' แล้วระบุตำบลที่รับผิดชอบ",
          "สามารถรีเซ็ตรหัสผ่าน หรือปิดการใช้งานบัญชีชั่วคราวได้ตลอดเวลา โดยไม่กระทบข้อมูลที่เคยส่งไว้",
        ],
      },
      {
        step: 3,
        title: "นำเข้าไฟล์ Excel มาตรฐาน (CK001–CK009)",
        desc: "แท็บ 'นำเข้าไฟล์ Excel (CK)' รองรับการอัปโหลดไฟล์แบบฟอร์มรายตำบลเพื่อนำเข้าข้อมูลจำนวนมากในครั้งเดียว",
        bullets: [
          "แนะนำให้กด 'ทดสอบนำเข้า (Dry-Run)' ก่อนเสมอ เพื่อตรวจดูจำนวนรายการและข้อความแจ้งเตือนก่อนบันทึกจริง",
          "เมื่อตรวจสอบเรียบร้อยแล้ว กด 'นำเข้าข้อมูลจริง (Commit)' ระบบจะอัปเดตฐานข้อมูลและบันทึกประวัติการนำเข้าไว้ให้ตรวจสอบย้อนหลัง",
        ],
      },
      {
        step: 4,
        title: "ตรวจสอบและแก้ไขคุณภาพข้อมูล (พิกัดนอกเขตตำบล & รูปภาพ)",
        desc: "แท็บ 'คุณภาพข้อมูล' ช่วยตรวจจับข้อมูลที่ผิดพลาดอัตโนมัติทั้ง 3 ตาราง (แหล่งน้ำ โครงการ และจุดปัญหา)",
        bullets: [
          "หมวด 'พิกัดนอกเขตตำบล (> 5 กม.)' — แสดงป้ายสีแดงพร้อมระยะทางที่คลาดเคลื่อน กด 'ดูแผนที่' เพื่อตรวจสอบ และกด 'แก้ไขพิกัด' เพื่อกรอกค่าละติจูด/ลองจิจูดที่ถูกต้องได้ทันที",
          "หมวด 'ไม่มีพิกัด GPS' และ 'ลิงก์รูปภาพผิดพลาด / ยังไม่มีรูปภาพ' — สามารถกดอัปโหลดภาพถ่ายใหม่หรือแก้ไขข้อมูลรายรายการได้จากหน้าจอเดียวกัน",
        ],
        tip: "เมื่อแก้ไขพิกัดจนอยู่ในเขตตำบลแล้ว รายการนั้นจะหายออกจากรายการแจ้งเตือนโดยอัตโนมัติ",
      },
    ],
  },
};

const FAQ_ITEMS = [
  {
    q: "ทำไมกดปุ่ม 'ใช้ตำแหน่งปัจจุบัน' (GPS) บนมือถือแล้วไม่ทำงาน?",
    a: "เบราว์เซอร์มือถือสมัยใหม่ (iOS/Android) กำหนดให้เปิดใช้ GPS อัตโนมัติได้เฉพาะเว็บไซต์ที่เป็น HTTPS เท่านั้น หากใช้งานผ่าน IP ภายใน (HTTP) เจ้าหน้าที่สามารถแตะหรือลากหมุดบนแผนที่ดาวเทียมในเขตตำบลของตนเองได้โดยตรง ซึ่งแม่นยำและใช้งานได้ทุกเครื่อง",
  },
  {
    q: "ทำไมพิกัดที่กรอกเข้าไปถึงไปโผล่อยู่นอกเขตตำบล?",
    a: "สาเหตุที่พบบ่อยที่สุดคือการกรอกพิกัดแบบองศา-ลิปดา-ฟิลิปดา (เช่น 15°56'47\") ลงเป็นตัวเลขทศนิยม (15.5647) แทนระบบทศนิยม (Decimal Degrees เช่น 15.9465) ระบบนี้ใช้พิกัดแบบทศนิยมมาตรฐาน Google Maps (ละติจูดประมาณ 14–18, ลองจิจูดประมาณ 101–105)",
  },
  {
    q: "จะพิมพ์รายงานสรุปของตำบลเพื่อนำไปเข้าที่ประชุมได้อย่างไร?",
    a: "ไปที่เมนู 'ข้อมูลรายตำบล' → คลิกปุ่ม 'รายงาน →' ของตำบลที่ต้องการ → กดปุ่ม 'พิมพ์รายงาน / PDF' มุมขวาบน จากนั้นเลือกเครื่องพิมพ์หรือเลือก 'Save as PDF' เพื่อบันทึกเป็นไฟล์ PDF 1–2 หน้า",
  },
  {
    q: "หากต้องการเพิ่มบัญชีเจ้าหน้าที่เก็บข้อมูล หรือลืมรหัสผ่าน ต้องทำอย่างไร?",
    a: "ติดต่อผู้ดูแลระบบส่วนกลางเพื่อสร้างบัญชีใหม่ (ผูกสิทธิ์ตามตำบล) หรือรีเซ็ตรหัสผ่านได้ที่เมนู 'จัดการข้อมูล' → แท็บ 'ผู้ใช้งานและสิทธิ์'",
  },
];

export default function UserGuide() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRole = searchParams.get("role") as GuideRole | null;
  const activeRole: GuideRole =
    rawRole && ["executive", "analyst", "officer", "admin"].includes(rawRole)
      ? rawRole
      : "executive";

  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const setRole = (role: GuideRole) => {
    setSearchParams({ role }, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const currentTab = ROLE_TABS.find((t) => t.id === activeRole) ?? ROLE_TABS[0];
  const content = GUIDE_CONTENT[activeRole];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 pb-14">
      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-navy-900 via-navy-800 to-hydro-700 text-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-sky-100">
                <BookOpen className="w-3.5 h-3.5" />
                <span>ศูนย์เรียนรู้และคู่มือการใช้งานบนระบบ</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                คู่มือการใช้งานระบบสารสนเทศแผนน้ำระดับตำบล
              </h1>
              <p className="text-sm text-sky-100/90 max-w-2xl">
                เลือกบทบาทของคุณด้านล่างเพื่อดูขั้นตอนการใช้งานจริง พร้อมภาพหน้าจอประกอบและปุ่มลัดไปยังแต่ละเมนู
              </p>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="no-print self-start sm:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-navy-900 hover:bg-sky-50 text-xs font-bold shadow-sm transition shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์คู่มือหน้านี้ / PDF</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 -mt-5 space-y-6">
        {/* Role Selector Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
          {ROLE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === activeRole;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRole(tab.id)}
                className={`text-left rounded-xl p-4 border transition shadow-card ${
                  isActive
                    ? `bg-gradient-to-br ${tab.accent} text-white border-transparent ring-2 ring-offset-2 ring-navy-900/20`
                    : "bg-white text-slate-800 border-slate-200 hover:border-hydro-400 hover:bg-sky-50/30"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive ? "bg-white/20 text-white" : "bg-slate-100 text-navy-900"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm leading-tight">{tab.label}</div>
                </div>
                <p
                  className={`text-xs mt-2 leading-relaxed ${
                    isActive ? "text-white/90" : "text-slate-500"
                  }`}
                >
                  {tab.shortDesc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Role Summary Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-hydro-700">
              คู่มือสำหรับ: {currentTab.label}
            </div>
            <div className="text-sm font-bold text-navy-900">{content.audience}</div>
            <p className="text-xs text-slate-600">{content.goal}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600 shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              {content.steps.length} ขั้นตอนหลัก
            </span>
          </div>
        </div>

        {/* Step-by-Step Cards */}
        <div className="space-y-5">
          {content.steps.map((item) => (
            <section
              key={item.step}
              className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden break-inside-avoid"
            >
              <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Text Column */}
                <div className={item.image ? "lg:col-span-6 space-y-3" : "lg:col-span-12 space-y-3"}>
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-navy-900 text-white font-bold text-sm flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-navy-900 leading-snug">
                        {item.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1">{item.desc}</p>
                    </div>
                  </div>

                  <ul className="space-y-2 pt-1 pl-1">
                    {item.bullets.map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-hydro-600 shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  {item.tip && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
                      <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">เคล็ดลับ: </span>
                        {item.tip}
                      </div>
                    </div>
                  )}

                  {item.actionTo && item.actionLabel && (
                    <div className="pt-1 no-print">
                      <Link
                        to={item.actionTo}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>

                {/* Screenshot Column */}
                {item.image && (
                  <div className="lg:col-span-6">
                    <figure
                      className={`group relative rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shadow-sm ${
                        item.isMobileShot ? "max-w-[260px] mx-auto" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: item.image!,
                            caption: item.imageCaption || item.title,
                          })
                        }
                        className="block w-full text-left relative focus:outline-none"
                        title="คลิกเพื่อขยายภาพ"
                      >
                        <img
                          src={item.image}
                          alt={item.imageCaption || item.title}
                          loading="lazy"
                          className="w-full h-auto block object-cover group-hover:scale-[1.01] transition duration-300"
                        />
                        <span className="no-print absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-medium backdrop-blur-sm opacity-90 group-hover:opacity-100">
                          <Maximize2 className="w-3 h-3" />
                          ขยายภาพ
                        </span>
                      </button>
                      {item.imageCaption && (
                        <figcaption className="px-3 py-2 bg-white border-t border-slate-200 text-[11px] text-slate-500">
                          {item.imageCaption}
                        </figcaption>
                      )}
                    </figure>
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>

        {/* Quick Icon Legend Strip */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card break-inside-avoid">
          <h3 className="text-sm font-bold text-navy-900 mb-3">
            สัญลักษณ์และเครื่องมือสำคัญในระบบ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <LegendCard
              icon={<MapPin className="w-4 h-4 text-hydro-600" />}
              title="กลุ่มหมุดรายตำบล (Cluster)"
              desc="คลิก 1 ครั้งเพื่อซูมเข้าสู่ขอบเขตตำบลและแยกหมุดแหล่งน้ำทั้งหมดออกโดยอัตโนมัติ"
            />
            <LegendCard
              icon={<Camera className="w-4 h-4 text-emerald-600" />}
              title="ภาพถ่ายภาคสนาม"
              desc="เก็บไฟล์ภาพบนเซิร์ฟเวอร์โดยตรง โหลดเร็ว และระบบย่อขนาดอัตโนมัติเมื่ออัปโหลดจากมือถือ"
            />
            <LegendCard
              icon={<FileSpreadsheet className="w-4 h-4 text-indigo-600" />}
              title="ส่งออก Excel / CSV"
              desc="ดาวน์โหลดตารางข้อมูลที่กรองไว้ไปเปิดใน Microsoft Excel ได้ทันที (รองรับภาษาไทย)"
            />
            <LegendCard
              icon={<AlertTriangle className="w-4 h-4 text-rose-600" />}
              title="ตรวจพิกัดนอกเขตตำบล"
              desc="ระบบ PostGIS ตรวจจับพิกัดที่ห่างจากขอบเขตตำบลเกิน 5 กม. เพื่อให้แอดมินตรวจสอบแก้ไข"
            />
            <LegendCard
              icon={<Users className="w-4 h-4 text-violet-600" />}
              title="สิทธิ์ตามบทบาท (RBAC)"
              desc="เจ้าหน้าที่ภาคสนามเข้าถึงได้เฉพาะตำบลของตน และข้อมูลต้องผ่านการอนุมัติก่อนเผยแพร่"
            />
            <LegendCard
              icon={<Upload className="w-4 h-4 text-amber-600" />}
              title="นำเข้าไฟล์ CK001–CK009"
              desc="รองรับการทดสอบนำเข้า (Dry-Run) เพื่อตรวจความถูกต้องก่อนบันทึกเข้าฐานข้อมูลจริง"
            />
          </div>
        </div>

        {/* FAQ & Troubleshooting */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-card break-inside-avoid">
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="w-5 h-5 text-hydro-600" />
            <h3 className="text-base font-bold text-navy-900">
              คำถามที่พบบ่อยและการแก้ปัญหาเบื้องต้น
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FAQ_ITEMS.map((faq, i) => (
              <div key={i} className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
                <div className="text-xs sm:text-sm font-bold text-navy-900">{faq.q}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Fullscreen Image Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/85 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-w-5xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-bold text-navy-900 truncate">
                {lightbox.caption}
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                aria-label="ปิดภาพขยาย"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[80vh] overflow-auto bg-slate-100 flex items-center justify-center p-2">
              <img
                src={lightbox.src}
                alt={lightbox.caption}
                className="max-w-full max-h-[76vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LegendCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
      <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <div className="font-bold text-navy-900">{title}</div>
        <p className="text-slate-500 mt-0.5 leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}
