import { ArrowLeft, ArrowRight, Building2, Check, CircleAlert, LoaderCircle, MapPin, Send, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { buildings, campusEmergency, departments } from '@/data/campus'
import { facilityTypes } from '@/data/options'
import { PageTitle, facilityIcons } from '@/components/common/shared'
import { Button } from '@/components/ui/button'
import { PhotoPicker } from '@/components/photos/photos'
import { useSubmitReport } from '@/hooks/use-submit-report'

const custom = '__custom'
const schema = z.object({
  buildingId: z.string().min(1, '건물을 선택해 주세요.'),
  floor: z.string().min(1, '층을 선택해 주세요.'),
  place: z.string().min(1, '세부 장소를 선택해 주세요.'),
  customPlace: z.string().trim().max(100, '세부 장소는 100자까지 입력할 수 있습니다.'),
  reportType: z.string().refine((value) => facilityTypes.some((type) => type.id === value), '고장 종류를 선택해 주세요.'),
  facilityId: z.string().trim().max(100, '시설 식별 정보는 100자까지 입력할 수 있습니다.'),
  description: z.string().trim().max(500, '상세 설명은 500자까지 입력할 수 있습니다.'),
  photos: z.array(z.instanceof(File)).min(1, '현장 사진을 한 장 이상 첨부해 주세요.').max(3),
}).superRefine((value, context) => {
  if (value.place === custom && !value.customPlace) {
    context.addIssue({ code: 'custom', path: ['customPlace'], message: '세부 장소를 입력해 주세요.' })
  }
})
type FacilityInput = z.infer<typeof schema>
const steps = ['장소 선택', '고장 종류', '사진 및 제출'] as const

export function FacilityForm() {
  const [step, setStep] = useState(0)
  const { register, control, trigger, watch, setValue, handleSubmit, formState: { errors } } = useForm<FacilityInput>({
    resolver: zodResolver(schema),
    defaultValues: { buildingId: '', floor: '', place: '', customPlace: '', reportType: '', facilityId: '', description: '', photos: [] },
  })
  const { submit, busy } = useSubmitReport()
  const [buildingId, floor, place, typeId] = watch(['buildingId', 'floor', 'place', 'reportType'])
  const building = buildings.find((entry) => entry.id === buildingId)
  const places = building?.floors.find((entry) => entry.floor === floor)?.places ?? []
  const selectedType = facilityTypes.find((entry) => entry.id === typeId)

  async function next() {
    const valid = await trigger(step === 0 ? ['buildingId', 'floor', 'place', 'customPlace'] : ['reportType', 'facilityId'], { shouldFocus: true })
    if (valid) setStep(step + 1)
  }
  const send = handleSubmit((values) => submit(values.photos, {
    category: 'FACILITY_REPORT', reportType: values.reportType, description: values.description,
    location: { buildingId: values.buildingId, floor: values.floor, detail: values.place === custom ? values.customPlace : values.place },
    details: { facilityId: values.facilityId || undefined },
  }))
  return <div className="page-narrow">
    <PageTitle title="기타 고장 신고" description="장소, 고장 종류, 현장 사진으로 시설 문제를 알려주세요." back="/student/report" />
    <ol className="stepper" aria-label="신고 작성 단계">{steps.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined}>
      <span>{index < step ? <Check size={14} /> : index + 1}</span>{label}</li>)}</ol>
    <form className="card panel stack" onSubmit={(event) => { if (step === 2) void send(event); else { event.preventDefault(); void next() } }}>
      {step === 0 && <>
        <h2 className="inline-heading"><MapPin size={21} />신고 장소</h2>
        <label className="field">건물 <small>필수</small>
          <select {...register('buildingId', { onChange: () => { setValue('floor', ''); setValue('place', ''); setValue('customPlace', '') } })}>
            <option value="">건물을 선택하세요</option>{buildings.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>{errors.buildingId && <span role="alert" className="field-error">{errors.buildingId.message}</span>}
        </label>
        <label className="field">층 <small>필수</small>
          <select disabled={!building} {...register('floor', { onChange: () => { setValue('place', ''); setValue('customPlace', '') } })}>
            <option value="">층을 선택하세요</option>{building?.floors.map((entry) => <option key={entry.floor}>{entry.floor}</option>)}
          </select>{errors.floor && <span role="alert" className="field-error">{errors.floor.message}</span>}
        </label>
        <label className="field">세부 장소 <small>필수</small>
          <select disabled={!floor} {...register('place')}>
            <option value="">세부 장소를 선택하세요</option>{places.map((entry) => <option key={entry}>{entry}</option>)}<option value={custom}>직접 입력</option>
          </select>{errors.place && <span role="alert" className="field-error">{errors.place.message}</span>}
        </label>
        {place === custom && <label className="field">세부 장소 직접 입력<input maxLength={100} placeholder="예시 · 413호 강의실" {...register('customPlace')} />
          {errors.customPlace && <span role="alert" className="field-error">{errors.customPlace.message}</span>}</label>}
      </>}
      {step === 1 && <>
        <fieldset className="fieldset">
          <legend><span className="inline-heading"><Wrench size={20} />고장 종류</span> <small>필수</small></legend>
          <div className="option-grid">{facilityTypes.map((entry) => {
            const Icon = facilityIcons[entry.id]
            return <label className="option-row facility-option" key={entry.id}><input type="radio" value={entry.id} {...register('reportType')} /><Icon size={18} /><span>{entry.label}</span></label>
          })}</div>{errors.reportType && <p role="alert" className="field-error">{errors.reportType.message}</p>}
        </fieldset>
        {selectedType && <div className="notice"><Building2 size={17} /><span>추천 담당 부서 <b>{departments[selectedType.department]}</b></span></div>}
        <label className="field">시설 식별 정보 <small>선택</small><input placeholder="예시 · 오른쪽 벽면 콘센트" maxLength={100} {...register('facilityId')} />
          <span className="muted">같은 장소에 시설이 여러 개 있다면 번호나 위치를 적어주세요.</span></label>
      </>}
      {step === 2 && <>
        <div className="form-summary"><MapPin size={19} /><div><strong>{building?.name} · {floor} · {place === custom ? watch('customPlace') : place}</strong>
          <span>{selectedType?.label}</span></div></div>
        <Controller control={control} name="photos" render={({ field }) => <PhotoPicker files={field.value} onChange={field.onChange}
          required disabled={busy} error={errors.photos?.message} />} />
        <label className="field">상세 설명 <small>선택</small>
          <textarea placeholder="예시 · 오른쪽 벽면 콘센트가 작동하지 않습니다." rows={3} maxLength={500} {...register('description')} />
          {errors.description && <span role="alert" className="field-error">{errors.description.message}</span>}
        </label>
      </>}
      {busy && <div className="notice" role="status"><LoaderCircle size={18} className="animate-spin" />시연용 AI 분류 및 중복 신고를 확인하고 있어요.</div>}
      <div className="form-actions">
        {step > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => setStep(step - 1)}><ArrowLeft size={17} />이전</Button>}
        {step < 2 ? <Button type="button" className="grow" onClick={() => void next()}>다음<ArrowRight size={18} /></Button> :
          <Button type="submit" className="grow" disabled={busy}><Send size={17} />{busy ? '신고 분석 중…' : '신고 제출하기'}</Button>}
      </div>
    </form>
    <aside className="notice notice-warn"><CircleAlert size={18} /><div><strong>즉시 대응이 필요한 위험 상황</strong>
      <p>위험한 시설 문제는 {campusEmergency.phone ? <a href={`tel:${campusEmergency.phone}`}>{campusEmergency.label}</a> : campusEmergency.label}으로 바로 연락해 주세요.</p></div></aside>
  </div>
}
