import { getProgramButtons } from '../../../../../features/programs/programButtons';
import { isFreeParticipationChallenge, singleCompletionMission } from '../../../../../utils/challengeParticipation';
import React, { useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { supabase } from '../../../../../supabaseClient';
import { noticesApi } from '../../../../../api/noticesApi';
import { CATEGORIES, MAX_IMAGES, MAX_PROGRAM_HAIFN_REWARD } from '../../utils/constants';
import { generateProgramInfoHtml, prepareNoticeForEdit, joinDateTime } from '../../utils/noticeHelpers';
import { compressImage } from '../../../../../utils/imageUtils';
import { fromKstInput, getMissingProgramDetails } from '../../../../../utils/programRecruitment';
import { isAccountAuthEnabled } from '../../../../../auth/accountAuthRuntime';
import { cachedAccountProfileId, uploadAccountImage } from '../../../../../auth/accountMedia';
import { MAX_DAILY_SESSION_FIELDS, resolveProgramApplicationScope } from '../../../../../utils/dailyProgramSessions';
import { programSettingsApi } from '../../../../../api/programSettingsApi';
import { materializeProgramApplicationForm } from '../../../../../features/programs/applicationFormModel';

// Hooks
import useNoticeForm from '../../hooks/useNoticeForm';
import useImageUpload from '../../hooks/useImageUpload';

// Sections
import BasicInfoSection from './BasicInfoSection';
import ProgramInfoSection from './ProgramInfoSection';
import PollBuilder from './PollBuilder';
import PostSettings from './PostSettings';

// Image Components
import ImageUploader from '../images/ImageUploader';
import ImagePreviewList from '../images/ImagePreviewList';
import ImageCropModal from '../images/ImageCropModal';

const WriteForm = ({ mode, editNoticeId, existingNotice, initialNotice, onSave, onCancel, flat = false, initialProgramDate }) => {
    const [isSaving, setIsSaving] = useState(false);

    const {
        formData,
        setFormData,
        updateField,
        resetForm,
        validateForm
    } = useNoticeForm(mode);

    useEffect(() => {
        if (!editNoticeId && initialProgramDate) setFormData(previous => ({ ...previous, program_date: previous.program_date || initialProgramDate }));
    }, [editNoticeId, initialProgramDate, setFormData]);

    const {
        selectedFiles,
        existingImages,
        setExistingImages,
        onDrop,
        openEditor,
        removeFile,
        handleDeleteExistingImage,
        resetImages,
        handleImageDragStart,
        handleImageDrop,
        handleImageDragOver,
        editorState
    } = useImageUpload();

    // Duplicates are new registrations; never assign the source notice ID.
    useEffect(() => {
        if (editNoticeId || !initialNotice) return;
        setFormData(initialNotice.formData);
        setExistingImages(initialNotice.images);
    }, [editNoticeId, initialNotice, setFormData, setExistingImages]);

    // Initialize form for editing
    useEffect(() => {
        if (editNoticeId && existingNotice) {
            const prepared = prepareNoticeForEdit(existingNotice);
            setFormData(prepared);
            if (existingNotice.images) {
                setExistingImages(existingNotice.images);
            } else if (existingNotice.image_url) {
                setExistingImages([existingNotice.image_url]);
            }
        }
    }, [editNoticeId, existingNotice, setFormData, setExistingImages]);

    useEffect(() => {
        if (!editNoticeId || formData.community_channel_id || formData._community_lookup_complete) return;
        let active = true;
        supabase.from('community_channels').select('id').eq('source_notice_id', editNoticeId).maybeSingle()
            .then(({ data }) => {
                if (active) { if (data?.id) { updateField('community_channel_id', data.id); updateField('_initial_community_channel_id', data.id); } updateField('_community_lookup_complete', true); }
            });
        return () => { active = false; };
    }, [editNoticeId, formData.community_channel_id, formData._community_lookup_complete, updateField]);

    const handleSaveNotice = async (e) => {
        e.preventDefault();

        const validation = validateForm();
        if (!validation.isValid) {
            alert(validation.message);
            return;
        }
        if (mode === CATEGORIES.PROGRAM && formData.is_recruiting && !formData.is_challenge && formData.schedule_mode === 'RECURRING' && formData.application_scope === 'SESSION') {
            const dailyFields = Array.isArray(formData.daily_session_fields) ? formData.daily_session_fields : [];
            const labels = dailyFields.map(field => String(field?.label || '').trim());
            if (labels.some(label => !label)) {
                alert('오늘 회차 항목의 이름을 모두 입력해주세요.');
                return;
            }
            if (new Set(labels).size !== labels.length) {
                alert('오늘 회차 항목 이름은 서로 다르게 입력해주세요.');
                return;
            }
        }
        const freeParticipation = isFreeParticipationChallenge(formData);
        if (mode === CATEGORIES.PROGRAM && formData.is_challenge) {
            if (freeParticipation && !formData.community_enabled) {
                alert('자유 참여형은 커뮤니티가 필요해요.');
                return;
            }
            const missions = Array.isArray(formData.challenge_missions) ? formData.challenge_missions : [];
            if (formData.challenge_format === 'ONLINE' && !formData.community_enabled && missions.length > 0) {
                alert('온라인 미션을 운영하려면 챌린지 커뮤니티를 사용해주세요.');
                return;
            }
            if ((formData.challenge_format !== 'ONLINE' || formData.community_enabled) && missions.length === 0) {
                alert('챌린지 미션을 하나 이상 추가해주세요.');
                return;
            }
            if (missions.some(mission => !String(mission.title || '').trim())) {
                alert('모든 미션의 이름을 입력해주세요.');
                return;
            }
            if (!freeParticipation && formData.challenge_format === 'ONLINE' && missions.some(mission => mission.schedule_type === 'FIXED_DATE' && !mission.fixed_date)) {
                alert('날짜 지정 미션의 수행 날짜를 선택해주세요.');
                return;
            }
        }
        const hasNowPushPlan = mode === CATEGORIES.PROGRAM && !formData.is_private
            && (formData.recruitment_push_plans || []).some(plan => plan.timing === 'NOW');
        const explicitPushResend = Boolean(formData.guest_properties?.recruitment_push_resend_nonce)
            && formData.guest_properties.recruitment_push_resend_nonce !== formData._saved_recruitment_push_resend_nonce;
        const newlyAddedNowPush = hasNowPushPlan && !formData._had_now_push_plan;
        if (hasNowPushPlan && (!editNoticeId || newlyAddedNowPush || explicitPushResend)
            && !window.confirm('프로그램을 저장한 직후 선택한 대상에게 푸시를 발송합니다. 지금 진행할까요?')) {
            return;
        }

        setIsSaving(true);
        try {
            const isProgram = mode === CATEGORIES.PROGRAM;
            let finalContent = formData.content;

            if (isProgram) {
                let validJoinedDate = '';
                const pVal = formData.program_date;
                if (pVal && pVal !== '') {
                    const parsed = new Date(pVal);
                    if (!isNaN(parsed.getTime())) {
                        validJoinedDate = pVal;
                    }
                }

                const combinedDateObj = {
                    ...formData,
                    program_date: validJoinedDate
                };
                const infoBlock = generateProgramInfoHtml(combinedDateObj);
                finalContent = infoBlock + finalContent;
            }

            // Image Handle Logic
            const uploadedUrls = [...existingImages];

            // Setup Storage
            if (selectedFiles.length > 0) {
                for (const item of selectedFiles) {
                    const file = item.file;
                    const compressedFile = await compressImage(file);
                    const fileExt = file.name.split('.').pop();
                    const fileName = `${Math.random()}.${fileExt}`;

                    let publicUrl;
                    if(isAccountAuthEnabled())publicUrl=await uploadAccountImage({profileId:cachedAccountProfileId(),kind:'notice',file:compressedFile});
                    else {
                    const { error: uploadError } = await supabase.storage
                        .from('notice-images')
                        .upload(fileName, compressedFile);

                    if (uploadError) throw uploadError;

                    ({ data: { publicUrl } } = supabase.storage
                        .from('notice-images')
                        .getPublicUrl(fileName));
                    }

                    uploadedUrls.push(publicUrl);
                }
            }

            // Handle Poll Images
            const processedPollOptions = [];
            if (formData.is_poll && formData.poll_options) {
                for (let i = 0; i < formData.poll_options.length; i++) {
                    const opt = formData.poll_options[i];
                    let finalUrl = opt.image_url || '';

                    if (opt.imageFile) {
                        const compressedFile = await compressImage(opt.imageFile);
                        const fileExt = opt.imageFile.name.split('.').pop();
                        const fileName = `poll_${Date.now()}_${Math.random()}.${fileExt}`;

                        if(isAccountAuthEnabled())finalUrl=await uploadAccountImage({profileId:cachedAccountProfileId(),kind:'notice',file:compressedFile});
                        else {
                        const { error: uploadError } = await supabase.storage
                            .from('notice-images')
                            .upload(fileName, compressedFile);

                        if (uploadError) throw uploadError;

                        const { data: { publicUrl } } = supabase.storage
                            .from('notice-images')
                            .getPublicUrl(fileName);
                        
                        finalUrl = publicUrl;
                        }
                    }

                    processedPollOptions.push({
                        id: opt.id,
                        title: opt.title,
                        description: opt.description || '',
                        image_url: finalUrl
                    });
                }
            }

            const noticeData = {
                title: formData.title,
                short_description: formData.short_description || '',
                content: finalContent,
                category: mode,
                is_sticky: formData.is_sticky,
                // Program delivery is owned by the database job queue.
                send_push: mode === CATEGORIES.PROGRAM ? false : formData.send_push === true,
                images: uploadedUrls,
                image_url: uploadedUrls.length > 0 ? uploadedUrls[0] : null,
                is_recruiting: !freeParticipation && formData.is_recruiting,
                // 기존 모집 일시는 DB에서 삭제가 금지되어 있다. 회차별 신청으로
                // 전환해 화면에서 사용하지 않더라도 저장된 값은 그대로 보존한다.
                recruitment_deadline: formData.recruitment_deadline
                    ? fromKstInput(formData.recruitment_deadline)
                    : null,
                target_regions: formData.target_regions,
                is_poll: formData.is_poll,
                allow_multiple_votes: formData.is_poll ? formData.allow_multiple_votes : false,
                poll_deadline: (formData.is_poll && formData.poll_deadline) 
                    ? new Date(formData.poll_deadline).toISOString() 
                    : null,
                poll_options: formData.is_poll ? processedPollOptions : []
            };

            if (isProgram) {
                const challengeHasTime = formData.is_challenge && formData.challenge_has_time === true;
                let finalProgramDate = null;
                const pVal = (formData.is_challenge && !challengeHasTime)
                    ? ''
                    : formData.program_date;
                if (pVal && pVal !== '') {
                    const parsedDate = new Date(pVal);
                    if (!isNaN(parsedDate.getTime())) {
                        finalProgramDate = fromKstInput(pVal);
                    }
                }
                noticeData.program_date = finalProgramDate;
                noticeData.recruitment_start_at = formData.recruitment_start_at
                    ? fromKstInput(formData.recruitment_start_at)
                    : null;
                noticeData.recruitment_details_ready = getMissingProgramDetails(formData).length === 0;
                noticeData.program_duration = (formData.is_challenge && !challengeHasTime)
                    ? ''
                    : (formData.program_duration || '');
                noticeData.program_location = (formData.is_challenge && formData.challenge_format === 'ONLINE') ? '' : (formData.program_location || '');
                
                noticeData.program_type = formData.program_type;
                
                const isHostEnabled = formData.enable_hosts === true;
                const allConfiguredHosts = (formData.hosts || []).filter(h => h && h.host_id);
                const activeHosts = isHostEnabled ? allConfiguredHosts : [];
                
                noticeData.hosts = activeHosts;
                noticeData.host_id = activeHosts[0]?.host_id || null;
                noticeData.host_one_liner = activeHosts[0]?.one_liner || null;

                noticeData.max_capacity = formData.max_capacity ? parseInt(formData.max_capacity) : null;
                noticeData.is_leader_only = formData.is_leader_only;
                const requestedHaifnReward = parseInt(formData.haifn_reward, 10) || 0;
                noticeData.haifn_reward = Math.min(
                    MAX_PROGRAM_HAIFN_REWARD,
                    Math.max(0, requestedHaifnReward)
                );
                noticeData.is_review_required = formData.is_review_required || false;
                                noticeData.is_private = formData.is_private || false;
                noticeData.is_challenge = formData.is_challenge || false;
                noticeData.challenge_success_message = formData.challenge_success_message || '';
                noticeData.challenge_show_haifn_btn = formData.challenge_show_haifn_btn || false;
                noticeData.challenge_format = formData.is_challenge ? (formData.challenge_format || 'OFFLINE') : 'OFFLINE';
                noticeData.community_enabled = formData.community_enabled === true;
                const gp = formData.guest_properties || { allow_guest: true, require_school: true, require_phone: true };
                noticeData.application_form = materializeProgramApplicationForm(
                    formData.application_form, gp
                );
                const configuredHosts = (formData.hosts || []).filter(h => h && h.host_id);
                noticeData.guest_properties = {
                    ...gp,
                    challenge_participation: freeParticipation ? 'OPEN' : undefined,
                    show_application_count: formData.show_application_count !== false,
                    schedule_mode: formData.is_challenge ? 'SINGLE' : (formData.schedule_mode || 'SINGLE'),
                    application_scope: resolveProgramApplicationScope(formData),
                    linked_challenge_id: resolveProgramApplicationScope(formData) === 'PROGRAM'
                        ? gp.linked_challenge_id || undefined : undefined,
                    // New writes keep open programs application-free. The legacy
                    // value remains readable on old records during migration.
                    open_participation_mode: 'NONE',
                    daily_session_fields: (Array.isArray(formData.daily_session_fields) ? formData.daily_session_fields : [])
                        .slice(0, MAX_DAILY_SESSION_FIELDS)
                        .map((field, index) => ({
                            id: String(field?.id || `field-${index + 1}`),
                            label: String(field?.label || '').trim(),
                            required: field?.required !== false,
                        }))
                        .filter(field => field.label),
                    recruitment_push_enabled: Array.isArray(formData.recruitment_push_plans) && formData.recruitment_push_plans.length > 0,
                    recruitment_push_plans: (formData.recruitment_push_plans || []).map(plan => ({
                        ...plan,
                        scheduled_at: plan.timing === 'CUSTOM' && plan.scheduled_at ? fromKstInput(plan.scheduled_at) : null
                    })),
                    recruitment_push_audience: formData.recruitment_push_audience || 'TARGET_REGIONS',
                    recruitment_push_timing: formData.recruitment_push_timing || 'AT_START',
                    recruitment_push_scheduled_at: formData.recruitment_push_timing === 'CUSTOM' && formData.recruitment_push_scheduled_at
                        ? fromKstInput(formData.recruitment_push_scheduled_at)
                        : null,
                    require_school: true,
                    require_phone: true,
                    cached_hosts: configuredHosts.length > 0 ? configuredHosts : (gp.cached_hosts || []),
                    challenge_has_time: challengeHasTime,
                    community_channel_id: noticeData.community_enabled ? (formData.community_channel_id || '') : '',
                    community_expected_channel_id: formData._initial_community_channel_id || '',
                    challenge_reward_criterion: freeParticipation ? undefined : formData.is_challenge
                        ? (['FIRST_MISSION', 'COUNT', 'PERCENT', 'ALL'].includes(formData.challenge_reward_criterion)
                            ? formData.challenge_reward_criterion : 'ALL') : 'ALL',
                    challenge_reward_percent: freeParticipation ? undefined : formData.is_challenge
                        ? Math.min(100, Math.max(1, Math.trunc(Number(formData.challenge_reward_percent) || 100))) : 100,
                    challenge_reward_count: freeParticipation ? undefined : Math.max(1, Math.trunc(Number(formData.challenge_reward_count) || 1)),
                    program_buttons: getProgramButtons(formData),
                    enable_post_program_button: false,
                    post_program_button_trigger: formData.post_program_button_trigger || 'start_time',
                    post_program_button_offset_minutes: Number(formData.post_program_button_offset_minutes || 0),
                    post_program_button_name: formData.post_program_button_name || '',
                    post_program_button_content: formData.post_program_button_content || '',
                    post_program_button_link: formData.post_program_button_link || '',
                    enable_group_assignment: false,
                    group_count: formData.group_count || 4,
                    enable_random_questions: false,
                    random_questions: formData.random_questions || [],
                    enable_feedback: formData.enable_feedback || false,
                    custom_feedback_config: gp.custom_feedback_config || { questions: [] }
                };
                const startDate = formData.program_start_date || formData.program_date;
                const endDate = formData.program_end_date;
                const days = formData.program_days || [];

                const isPeriodRequired = formData.is_challenge || formData.schedule_mode === 'RECURRING';
                noticeData.program_start_date = (isPeriodRequired && startDate)
                    ? new Date(startDate).toISOString().split('T')[0]
                    : null;
                noticeData.program_end_date = (isPeriodRequired && endDate)
                    ? new Date(endDate).toISOString().split('T')[0]
                    : null;
                noticeData.program_days = formData.schedule_mode === 'RECURRING' ? days : [];

                if (!editNoticeId && !noticeData.program_status) {
                    noticeData.program_status = 'ACTIVE';
                }
            }

            let surveyToSave = null;
            if (isProgram && formData.enable_feedback && formData._program_survey_definition) {
                const original = formData._program_survey_original_definition;
                const changed = !formData._program_survey_form_id
                    || JSON.stringify(original) !== JSON.stringify(formData._program_survey_definition)
                    || formData._program_survey_template_id !== formData._program_survey_original_template_id;
                if (changed) {
                    surveyToSave = {
                        form_id: formData._program_survey_form_id || null,
                        template_id: formData._program_survey_template_id || null,
                        definition: formData._program_survey_definition,
                    };
                }
            }
            let savedNotice;
            if (isProgram) {
                savedNotice = await programSettingsApi.save({
                    noticeId: editNoticeId || null,
                    notice: noticeData,
                    expectedFormRevision: editNoticeId
                        ? existingNotice?.application_form_revision : null,
                    survey: surveyToSave,
                    missions: formData.is_challenge ? (formData.challenge_missions || []).map(
                        mission => freeParticipation ? singleCompletionMission(mission) : mission
                    ) : null,
                });
            } else {
                savedNotice = editNoticeId
                    ? await noticesApi.update(editNoticeId, noticeData)
                    : await noticesApi.create(noticeData);
            }
            if (savedNotice.survey?.version_id) {
                noticeData.guest_properties = {
                    ...(noticeData.guest_properties || {}),
                    survey_version_id: savedNotice.survey.version_id,
                };
            }

            onSave({
                ...noticeData,
                id: savedNotice.id,
                ...(isProgram ? { application_form_revision: savedNotice.application_form_revision } : {}),
                challenge_missions: formData.challenge_missions || [],
            });

        } catch (error) {
            console.error('Save error:', error);
            if (['PGRST204', '42703'].includes(error.code) && /recruitment_(start_at|details_ready)/.test(error.message || '')) {
                alert('모집 기간 저장을 위한 DB 변경안이 아직 적용되지 않았습니다. 운영 DB 적용 후 다시 저장해주세요. 입력 내용은 유지됩니다.');
                return;
            }
            alert('저장 중 오류가 발생했습니다: ' + (error.message || error.details || JSON.stringify(error)));
        } finally {
            setIsSaving(false);
        }
    };

    const imageUploadSection = (
        <section aria-label="상세 이미지" className="space-y-4 border-t border-slate-200 pt-6">
            <p className="text-sm font-bold text-slate-800">상세 이미지 <span className="ml-2 text-xs font-semibold text-slate-500">최대 {MAX_IMAGES}장</span></p>
            <ImagePreviewList
                existingImages={existingImages}
                selectedFiles={selectedFiles}
                onDragStart={handleImageDragStart}
                onDrop={handleImageDrop}
                onDragOver={handleImageDragOver}
                onDeleteExisting={handleDeleteExistingImage}
                onDeleteSelected={removeFile}
                onEditSelected={openEditor}
            />
            {(existingImages.length + selectedFiles.length) < MAX_IMAGES && (
                <ImageUploader onDrop={onDrop} currentCount={existingImages.length + selectedFiles.length} />
            )}
        </section>
    );

    return (
        <form 
            id="write-form"
            onSubmit={handleSaveNotice} 
            className={flat 
                ? "animate-fade-in-up space-y-6 md:space-y-8" 
                : "bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] animate-fade-in-up space-y-6 md:space-y-8"
            }
        >
            <div className="space-y-8 md:space-y-10">
                <BasicInfoSection 
                    mode={mode} 
                    title={formData.title} 
                    shortDescription={formData.short_description}
                    content={formData.content} 
                    onTitleChange={(v) => updateField('title', v)} 
                    onShortDescChange={(v) => updateField('short_description', v)}
                    onContentChange={(v) => updateField('content', v)} 
                />

                {mode === CATEGORIES.PROGRAM ? (
                    <>
                        {imageUploadSection}
                        <ProgramInfoSection formData={formData} updateField={updateField} flat={flat}
                            noticeId={editNoticeId} savedChallengeId={existingNotice?.guest_properties?.linked_challenge_id}
                            publishingSettings={<>
                                <PostSettings formData={formData} updateField={updateField} mode={mode} noticeId={editNoticeId} />
                                <PollBuilder formData={formData} updateField={updateField} />
                            </>} />
                    </>
                ) : (
                    <>
                        <PollBuilder formData={formData} updateField={updateField} />
                    <PostSettings formData={formData} updateField={updateField} mode={mode} noticeId={editNoticeId} />
                        {imageUploadSection}
                    </>
                )}

                {/* --- Action Buttons --- */}
                <div className="flex gap-4 border-t border-slate-200 pt-8">
                    <button 
                        type="button" 
                        onClick={onCancel} 
                        className="flex-1 rounded-2xl border border-gray-100 bg-gray-50 py-4 font-bold text-gray-600 hover:bg-gray-100"
                    >
                        취소하기
                    </button>
                    <button 
                        type="submit" 
                        disabled={isSaving} 
                        className={`flex-1 rounded-2xl py-4 font-bold text-white ${isSaving ? 'cursor-not-allowed bg-blue-300' : 'bg-blue-600 hover:bg-blue-700'}`}
                    >
                        {isSaving ? '저장 중...' : (editNoticeId ? '수정하기' : '등록하기')}
                    </button>
                </div>
            </div>

            <ImageCropModal 
                isOpen={editorState.showEditor}
                imageSrc={editorState.editorImageSrc}
                crop={editorState.crop}
                zoom={editorState.zoom}
                rotation={editorState.rotation}
                onCropChange={editorState.setCrop}
                onZoomChange={editorState.setZoom}
                onRotationChange={editorState.setRotation}
                onCropComplete={(croppedArea, croppedAreaPixels) => editorState.setCroppedAreaPixels(croppedAreaPixels)}
                onSave={editorState.saveEditedImage}
                onClose={() => editorState.setShowEditor(false)}
            />
        </form>
    );
};

WriteForm.propTypes = {
    mode: PropTypes.string.isRequired,
    editNoticeId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    existingNotice: PropTypes.object,
    initialNotice: PropTypes.object,
    onSave: PropTypes.func.isRequired,
    onCancel: PropTypes.func.isRequired,
    flat: PropTypes.bool
};

export default React.memo(WriteForm);
